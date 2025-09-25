using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ClaimsApi.Data;
using ClaimsApi.Models;
using Amazon.S3;
using Amazon.S3.Model;
using System.IO;

namespace ClaimsApi.Controllers;

[ApiController]
[Route("api/claims/{id:guid}/documents")]
public class DocumentsController : ControllerBase
{
    private readonly ClaimsDbContext _db;
    private readonly IAmazonS3 _s3;
    private readonly IConfiguration _cfg;

    public DocumentsController(ClaimsDbContext db, IAmazonS3 s3, IConfiguration cfg)
    {
        _db = db; _s3 = s3; _cfg = cfg;
    }

    // Ensure JSON binds even if naming policies change
    public record UploadUrlRequest(
        [property: JsonPropertyName("fileName")] string FileName,
        [property: JsonPropertyName("contentType")] string? ContentType,
        [property: JsonPropertyName("size")] long? Size
    );

    public record UploadUrlResponse(string Key, string UploadUrl, string? ViewUrl);

    public record ConfirmUploadRequest(
        [property: JsonPropertyName("key")] string Key,
        [property: JsonPropertyName("fileName")] string? FileName,
        [property: JsonPropertyName("contentType")] string? ContentType,
        [property: JsonPropertyName("size")] long? Size
    );

    [HttpPost("upload-url")]
    public async Task<ActionResult<UploadUrlResponse>> GetUploadUrl(Guid id, [FromBody] UploadUrlRequest req)
    {
        var claim = await _db.Claims.FirstOrDefaultAsync(c => c.Id == id);
        if (claim == null) return NotFound("Claim not found");

        var bucket = _cfg["Aws:Bucket"] ?? throw new InvalidOperationException("Aws:Bucket missing");
        var prefix = _cfg["Aws:KeyPrefix"] ?? "claims-docs/";

        var safeName = string.IsNullOrWhiteSpace(req.FileName) ? "file" : req.FileName.Trim();
        var key = $"{prefix}{id}/{Guid.NewGuid()}_{safeName}";

        var putReq = new GetPreSignedUrlRequest
        {
            BucketName = bucket,
            Key = key,
            Verb = HttpVerb.PUT,
            Expires = DateTime.UtcNow.AddMinutes(10),
            ContentType = string.IsNullOrWhiteSpace(req.ContentType) ? "application/octet-stream" : req.ContentType
        };
        var url = _s3.GetPreSignedURL(putReq);

        var viewUrl = $"https://{bucket}.s3.amazonaws.com/{Uri.EscapeDataString(key)}";
        return Ok(new UploadUrlResponse(key, url, viewUrl));
    }

    [HttpPost("confirm")]
    public async Task<ActionResult<object>> Confirm(Guid id, [FromBody] ConfirmUploadRequest req)
    {
        var claim = await _db.Claims.FirstOrDefaultAsync(c => c.Id == id);
        if (claim == null) return NotFound("Claim not found");

        // Always produce a name – prefer explicit fileName, else derive from key
        var safeName = string.IsNullOrWhiteSpace(req.FileName)
            ? Path.GetFileName(req.Key ?? "file")
            : req.FileName.Trim();

        var doc = new Document
        {
            ClaimId     = id,
            Name        = safeName,                                           // ← FORCE a name
            S3Key       = req.Key,
            ContentType = string.IsNullOrWhiteSpace(req.ContentType) ? "application/octet-stream" : req.ContentType,
            Size        = req.Size,
            UploadedAt  = DateTime.UtcNow
        };

        _db.Documents.Add(doc);
        claim.LastUpdatedUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        // thin DTO to avoid circular refs
        return Ok(new { doc.Id, doc.Name, doc.S3Key, doc.ContentType, doc.Size, doc.UploadedAt });
    }
}

using System;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ClaimsApi.Data;
using ClaimsApi.Models;
using Amazon.S3;
using Amazon.S3.Model;
using System.IO;
using System.Collections.Generic;
using System.Linq;

namespace ClaimsApi.Controllers;

[ApiController]
[Route("api/claims/{id:guid}/documents")]
public class DocumentsController : ControllerBase
{
    private readonly ClaimsDbContext _db;
    private readonly IAmazonS3 _s3;
    private readonly IConfiguration _cfg;

    private static readonly HashSet<char> InvalidFileNameChars = new(Path.GetInvalidFileNameChars());

    private static readonly IReadOnlyDictionary<string, string> ContentTypeToExtension =
        new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["application/pdf"] = ".pdf",
            ["image/png"] = ".png",
            ["image/jpeg"] = ".jpg",
            ["image/jpg"] = ".jpg",
            ["image/gif"] = ".gif",
            ["application/msword"] = ".doc",
            ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"] = ".docx",
            ["application/vnd.ms-excel"] = ".xls",
            ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"] = ".xlsx",
            ["text/plain"] = ".txt",
            ["application/zip"] = ".zip"
        };

    public DocumentsController(ClaimsDbContext db, IAmazonS3 s3, IConfiguration cfg)
    {
        _db = db;
        _s3 = s3;
        _cfg = cfg;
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
        if (!prefix.EndsWith("/", StringComparison.Ordinal))
            prefix += "/";

        var safeFileName = BuildSafeFileName(req.FileName, null, req.ContentType);
        var keyFileName = safeFileName.Replace(' ', '_');
        var key = $"{prefix}{id}/{DateTime.UtcNow:yyyyMMddHHmmssfff}-{Guid.NewGuid():N}-{keyFileName}";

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

        var safeName = BuildSafeFileName(req.FileName, req.Key, req.ContentType);

        var doc = new Document
        {
            ClaimId = id,
            Name = safeName,
            S3Key = req.Key,
            ContentType = string.IsNullOrWhiteSpace(req.ContentType) ? "application/octet-stream" : req.ContentType,
            Size = req.Size,
            UploadedAt = DateTime.UtcNow
        };

        _db.Documents.Add(doc);
        claim.LastUpdatedUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return Ok(new { doc.Id, doc.Name, doc.S3Key, doc.ContentType, doc.Size, doc.UploadedAt });
    }

    private static string BuildSafeFileName(string? provided, string? key, string? contentType)
    {
        var candidate = string.IsNullOrWhiteSpace(provided) ? key : provided;
        candidate = candidate ?? "document";

        candidate = candidate.Replace('\\', '/');
        candidate = Path.GetFileName(candidate);

        if (string.IsNullOrWhiteSpace(candidate))
            candidate = "document";

        var cleaned = new string(candidate.Select(ch => InvalidFileNameChars.Contains(ch) ? '-' : ch).ToArray());
        if (string.IsNullOrWhiteSpace(cleaned))
            cleaned = "document";

        var extension = Path.GetExtension(cleaned);
        var baseName = Path.GetFileNameWithoutExtension(cleaned);

        if (string.IsNullOrWhiteSpace(baseName))
            baseName = "document";

        if (string.IsNullOrEmpty(extension))
        {
            var fallbackExt = Path.GetExtension(key ?? string.Empty);
            if (!string.IsNullOrEmpty(fallbackExt))
            {
                extension = fallbackExt;
            }
            else if (!string.IsNullOrWhiteSpace(contentType) &&
                     ContentTypeToExtension.TryGetValue(contentType, out var mappedExt))
            {
                extension = mappedExt;
            }
        }

        if (baseName.Length > 80)
        {
            baseName = baseName.Substring(0, 80);
            baseName = baseName.TrimEnd('-', '_', '.', ' ');
            if (string.IsNullOrWhiteSpace(baseName))
                baseName = "document";
        }

        if (!string.IsNullOrEmpty(extension) && !extension.StartsWith('.'))
            extension = "." + extension;

        return string.IsNullOrWhiteSpace(extension) ? baseName : $"{baseName}{extension}";
    }
}


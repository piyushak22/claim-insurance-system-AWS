using ClaimsApi.Data;
using ClaimsApi.Dtos;
using ClaimsApi.Models;
using ClaimsApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Linq;

namespace ClaimsApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ClaimsController : ControllerBase
{
    private readonly ClaimsDbContext _db;
    private readonly IWorkflowService _wf;

    public ClaimsController(ClaimsDbContext db, IWorkflowService wf)
    {
        _db = db;
        _wf = wf;
    }

    // GET /api/claims
    [HttpGet]
    public async Task<IActionResult> GetAll() =>
        Ok(await _db.Claims
            .AsNoTracking()
            .Select(c => new ClaimListDto
            {
                Id = c.Id,
                PolicyHolder = c.PolicyHolder,
                PolicyNumber = c.PolicyNumber,
                Stage = c.Stage,
                LastUpdatedUtc = c.LastUpdatedUtc,
                DocumentCount = c.Documents.Count()
            })
            .OrderByDescending(c => c.LastUpdatedUtc)
            .ToListAsync());

    // GET /api/claims/{id}
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id)
    {
        var c = await _db.Claims
            .AsNoTracking()
            .Include(x => x.Documents)
            .Include(x => x.History)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (c is null) return NotFound();

        var dto = new ClaimDetailDto
        {
            Id = c.Id,
            PolicyHolder = c.PolicyHolder,
            PolicyNumber = c.PolicyNumber,
            Stage = c.Stage,
            Status = c.Status,
            LastUpdatedUtc = c.LastUpdatedUtc,
            // Add FraudScore here only if it exists on your model: FraudScore = c.FraudScore,
            Documents = (c.Documents ?? Enumerable.Empty<Document>())
                .Select(d => d.Name ?? string.Empty)
                .ToList(),
            History = (c.History ?? Enumerable.Empty<StageTransition>())
                .OrderByDescending(h => h.AtUtc)
                .Select(h => new StageEventDto
                {
                    AtUtc = h.AtUtc,
                    From = h.From,
                    To = h.To,
                    Note = h.Note
                })
                .ToList()
        };

            return Ok(new {
                id = c.Id,
                policyHolder = c.PolicyHolder,
                policyNumber = c.PolicyNumber,
                stage = c.Stage,
                status = c.Status,
                createdAt = c.CreatedAt,
                closedAt = c.ClosedAt,
                documents = c.Documents
                    .OrderBy(d => d.Id)
                    .Select(d => new { d.Id, d.Name, d.S3Key, d.ContentType, d.Size, d.UploadedAt }),
                history = c.History
                    .OrderByDescending(h => h.AtUtc)
                    .Select(h => new { h.From, h.To, h.AtUtc, h.Note })
                });
    }

    // POST /api/claims
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateClaimDto dto)
    {
        var claim = new Claim
        {
            PolicyHolder = dto.PolicyHolder,
            PolicyNumber = dto.PolicyNumber,
            Stage = ClaimStage.InitialFiling,
            Status = "Open",
            LastUpdatedUtc = DateTime.UtcNow
        };

        _db.Claims.Add(claim);
        await _db.SaveChangesAsync();

        // Return 201 with a small list DTO (UI does a reload anyway)
        var created = new ClaimListDto
        {
            Id = claim.Id,
            PolicyHolder = claim.PolicyHolder,
            PolicyNumber = claim.PolicyNumber,
            Stage = claim.Stage,
            LastUpdatedUtc = claim.LastUpdatedUtc,
            DocumentCount = 0
        };

        return CreatedAtAction(nameof(GetById), new { id = claim.Id }, created);
    }

  
    // Controllers/ClaimsController.cs  (only the Advance action shown)

    [HttpPatch("{id:guid}/advance")]
    public async Task<IActionResult> Advance(Guid id)
    {
        var (ok, reason) = await _wf.CanAdvanceAsync(id);
        if (!ok) return BadRequest(new { message = reason }); // <= shows banner in UI

        await _wf.AdvanceAsync(id);

        // return fresh claim with related data
        var c = await _db.Claims
            .Include(x => x.Documents)
            .Include(x => x.History)
            .FirstAsync(x => x.Id == id);

        return Ok(c);
    }

    // GET /api/claims/search?q=&stage=&page=1&pageSize=20
    [HttpGet("search")]
    public async Task<IActionResult> Search(
        [FromQuery] string? q,
        [FromQuery] ClaimStage? stage,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20)
    {
        var query = _db.Claims.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(q))
            query = query.Where(c =>
                EF.Functions.Like(c.PolicyHolder, $"%{q}%") ||
                EF.Functions.Like(c.PolicyNumber, $"%{q}%") ||
                EF.Functions.Like(c.Stage.ToString(), $"%{q}%"));

        if (stage.HasValue)
            query = query.Where(c => c.Stage == stage);

        var total = await query.CountAsync();

        var items = await query
            .OrderByDescending(c => c.LastUpdatedUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(c => new ClaimListDto
            {
                Id = c.Id,
                PolicyHolder = c.PolicyHolder,
                PolicyNumber = c.PolicyNumber,
                Stage = c.Stage,
                Status = c.Status,
                LastUpdatedUtc = c.LastUpdatedUtc,
                DocumentCount = c.Documents.Count()
            })
            .ToListAsync();

        return Ok(new { total, items, page, pageSize });
    }
}

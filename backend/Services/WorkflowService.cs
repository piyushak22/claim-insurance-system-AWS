using ClaimsApi.Data;
using ClaimsApi.Events;
using ClaimsApi.Models;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace ClaimsApi.Services;

public class WorkflowService : IWorkflowService {
    private readonly ClaimsDbContext _db;
    private readonly IMediator _mediator;
    public WorkflowService(ClaimsDbContext db, IMediator mediator) { _db=db; _mediator=mediator; }

    public async Task<(bool ok, string reason)> CanAdvanceAsync(Guid id) {
        var c = await _db.Claims.Include(x=>x.Documents).FirstOrDefaultAsync(x=>x.Id==id);
        if (c==null) return (false,"Not found");
        if (c.Stage==ClaimStage.CaseClosure) return (false,"Already closed");
        if (c.Stage==ClaimStage.DocumentCollection && c.Documents.Count<2)
            return (false,"Need at least 2 documents before Preliminary Review.");
        return (true,"");
    }

    public async Task<Claim> AdvanceAsync(Guid id) {
        var c = await _db.Claims.FirstAsync(x=>x.Id==id);
        var from = c.Stage;
        var next = (int)c.Stage + 1;
        if (next>(int)ClaimStage.CaseClosure) return c;
        c.Stage = (ClaimStage)next;
        if (c.Stage==ClaimStage.CaseClosure) c.Status="Closed";
        c.LastUpdatedUtc = DateTime.UtcNow;

        _db.StageTransitions.Add(new StageTransition{
            ClaimId=c.Id, From=from, To=c.Stage, Note=$"{from}→{c.Stage}"
        });
        await _db.SaveChangesAsync();
        await _mediator.Publish(new ClaimAdvancedEvent(c.Id, c.Stage));
        return c;
    }

    public async Task<Document> AddDocumentAsync(Guid id, string name) {
        var doc = new Document{ ClaimId=id, Name=name };
        _db.Documents.Add(doc);
        var c = await _db.Claims.FirstAsync(x=>x.Id==id);
        c.LastUpdatedUtc = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return doc;
    }
}

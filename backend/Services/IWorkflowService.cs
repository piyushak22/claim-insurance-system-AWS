using ClaimsApi.Models;

namespace ClaimsApi.Services;

public interface IWorkflowService {
    Task<(bool ok, string reason)> CanAdvanceAsync(Guid claimId);
    Task<Claim> AdvanceAsync(Guid claimId);
    Task<Document> AddDocumentAsync(Guid claimId, string name);
}

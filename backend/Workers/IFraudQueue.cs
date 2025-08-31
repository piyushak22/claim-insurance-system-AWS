namespace ClaimsApi.Workers;
public interface IFraudQueue {
    void Enqueue(Guid claimId);
    bool TryDequeue(out Guid claimId);
}

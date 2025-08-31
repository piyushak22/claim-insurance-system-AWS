using System.Collections.Concurrent;
namespace ClaimsApi.Workers;
public class FraudQueue : IFraudQueue {
    private readonly ConcurrentQueue<Guid> _q = new();
    public void Enqueue(Guid id) => _q.Enqueue(id);
    public bool TryDequeue(out Guid id) => _q.TryDequeue(out id);
}

using ClaimsApi.Data;
using ClaimsApi.Events;
using ClaimsApi.Models;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace ClaimsApi.Workers;

public class FraudCheckWorker : BackgroundService, INotificationHandler<ClaimAdvancedEvent> {
    private readonly ILogger<FraudCheckWorker> _log;
    private readonly IServiceScopeFactory _scope;
    private readonly IFraudQueue _queue;

    public FraudCheckWorker(ILogger<FraudCheckWorker> log, IServiceScopeFactory scope, IFraudQueue queue) {
        _log = log; _scope = scope; _queue = queue;
    }

    // When a claim moves into FraudCheck, enqueue it for scoring
    public Task Handle(ClaimAdvancedEvent e, CancellationToken ct) {
        if (e.NewStage == ClaimStage.FraudCheck) {
            _queue.Enqueue(e.ClaimId);
            _log.LogInformation("Enqueued {ClaimId} for fraud scoring.", e.ClaimId);
        }
        return Task.CompletedTask;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken) {
        _log.LogInformation("Fraud worker started.");
        var rnd = new Random();
        while (!stoppingToken.IsCancellationRequested) {
            if (_queue.TryDequeue(out var id)) {
                using var s = _scope.CreateScope();
                var db = s.ServiceProvider.GetRequiredService<ClaimsDbContext>();
                var c = await db.Claims.FirstOrDefaultAsync(x=>x.Id==id, stoppingToken);
                if (c != null) {
                    // Simulate external ML call
                    await Task.Delay(1000, stoppingToken);
                    c.FraudScore = Math.Round((decimal)rnd.NextDouble(), 2); // 0..1
                    c.LastUpdatedUtc = DateTime.UtcNow;

                    if (c.Stage == ClaimStage.FraudCheck) {
                        c.Stage = ClaimStage.ApprovalOrDenial;
                        db.StageTransitions.Add(new StageTransition{
                            ClaimId=c.Id, From=ClaimStage.FraudCheck, To=ClaimStage.ApprovalOrDenial, Note="Fraud scored"
                        });
                    }
                    await db.SaveChangesAsync(stoppingToken);
                    _log.LogInformation("Fraud score set for {ClaimId}: {Score}", c.Id, c.FraudScore);
                }
            } else {
                await Task.Delay(300, stoppingToken);
            }
        }
    }
}

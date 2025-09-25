using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace ClaimsApi.Models;

public class Claim {
    public Guid Id { get; set; } = Guid.NewGuid();
    [Required] public string PolicyHolder { get; set; } = string.Empty;
    [Required] public string PolicyNumber { get; set; } = string.Empty;
    public ClaimStage Stage { get; set; } = ClaimStage.InitialFiling;
    public string Status { get; set; } = "Open";
    public DateTime LastUpdatedUtc { get; set; } = DateTime.UtcNow;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? ClosedAt { get; set; }
    public decimal? FraudScore { get; set; }

    public ICollection<Document> Documents { get; set; } = new List<Document>();
    public ICollection<StageTransition> History { get; set; } = new List<StageTransition>();
}

public class StageTransition {
    public int Id { get; set; }
    public Guid ClaimId { get; set; }

    [JsonIgnore]                     // 🔴 prevents cycles (History -> Claim -> History -> ...)
    public Claim Claim { get; set; } = default!;

    public ClaimStage From { get; set; }
    public ClaimStage To { get; set; }
    public DateTime AtUtc { get; set; } = DateTime.UtcNow;
    public string Note { get; set; } = "";
}

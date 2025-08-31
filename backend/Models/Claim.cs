using System.ComponentModel.DataAnnotations;

namespace ClaimsApi.Models;

public class Claim {
    public Guid Id { get; set; } = Guid.NewGuid();
    [Required] public string PolicyHolder { get; set; } = string.Empty;
    [Required] public string PolicyNumber { get; set; } = string.Empty;
    public ClaimStage Stage { get; set; } = ClaimStage.InitialFiling;
    public string Status { get; set; } = "Open"; // Open | Closed
    public DateTime LastUpdatedUtc { get; set; } = DateTime.UtcNow;

    // Advanced bits
    public decimal? FraudScore { get; set; } // background worker writes this
    public ICollection<Document> Documents { get; set; } = new List<Document>();
    public ICollection<StageTransition> History { get; set; } = new List<StageTransition>();
}

public class Document {
    public int Id { get; set; }
    public Guid ClaimId { get; set; }
    public Claim Claim { get; set; } = default!;
    public string Name { get; set; } = string.Empty;
    public DateTime UploadedUtc { get; set; } = DateTime.UtcNow;
}

public class StageTransition {
    public int Id { get; set; }
    public Guid ClaimId { get; set; }
    public Claim Claim { get; set; } = default!;
    public ClaimStage From { get; set; }
    public ClaimStage To { get; set; }
    public DateTime AtUtc { get; set; } = DateTime.UtcNow;
    public string Note { get; set; } = "";
}

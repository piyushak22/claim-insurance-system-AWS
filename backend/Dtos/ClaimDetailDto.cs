using System;
using System.Collections.Generic;
using ClaimsApi.Models;

namespace ClaimsApi.Dtos
{
    public class ClaimDetailDto
    {
        public Guid Id { get; set; }
        public string PolicyHolder { get; set; } = string.Empty;
        public string PolicyNumber { get; set; } = string.Empty;
        public ClaimStage Stage { get; set; }
        public string Status { get; set; } = "Open";
        public DateTime LastUpdatedUtc { get; set; }

        // Uncomment if your model actually has this property:
        // public double? FraudScore { get; set; }

        public List<string> Documents { get; set; } = new();
        public List<StageEventDto> History { get; set; } = new();
    }
}

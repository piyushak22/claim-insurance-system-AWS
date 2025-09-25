using System;
using System.Text.Json.Serialization;

namespace ClaimsApi.Models
{
    public class Document
    {
        public int Id { get; set; }

        public Guid ClaimId { get; set; }

        [JsonIgnore]                               // 🔴 prevents cycles
        public Claim Claim { get; set; } = default!;

        public string Name { get; set; } = string.Empty;

        // S3 metadata
        public string? S3Key { get; set; }
        public string? ContentType { get; set; }
        public long? Size { get; set; }
        public DateTime UploadedAt { get; set; } = DateTime.UtcNow;
    }
}

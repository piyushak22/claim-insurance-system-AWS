using ClaimsApi.Models;
using Microsoft.EntityFrameworkCore;

namespace ClaimsApi.Data;

public class ClaimsDbContext : DbContext
{
    public ClaimsDbContext(DbContextOptions<ClaimsDbContext> options) : base(options) {}

    public DbSet<Claim> Claims => Set<Claim>();
    public DbSet<Document> Documents => Set<Document>();
    public DbSet<StageTransition> StageTransitions => Set<StageTransition>();

    protected override void OnModelCreating(ModelBuilder mb)
    {
        // Claim
        mb.Entity<Claim>(e =>
        {
            e.HasKey(c => c.Id);
            e.Property(c => c.Stage).HasConversion<int>();
            e.HasMany(c => c.Documents)
             .WithOne(d => d.Claim)
             .HasForeignKey(d => d.ClaimId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasMany(c => c.History)
             .WithOne(h => h.Claim)
             .HasForeignKey(h => h.ClaimId)
             .OnDelete(DeleteBehavior.Cascade);
        });

        // StageTransition
        mb.Entity<StageTransition>(e =>
        {
            e.HasKey(s => s.Id);
            e.Property(s => s.From).HasConversion<int>();
            e.Property(s => s.To).HasConversion<int>();
        });

        // Document
        mb.Entity<Document>(e =>
        {
            e.HasKey(d => d.Id);
            e.Property(d => d.Id).ValueGeneratedOnAdd();   // auto-increment (SQLite)
            e.Property(d => d.Name).IsRequired();
            // The other props (S3Key, ContentType, Size, UploadedAt) are fine as-is
        });
    }
}

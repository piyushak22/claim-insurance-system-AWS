using ClaimsApi.Models;
using Microsoft.EntityFrameworkCore;

namespace ClaimsApi.Data;

public class ClaimsDbContext : DbContext {
    public ClaimsDbContext(DbContextOptions<ClaimsDbContext> options) : base(options) {}

    public DbSet<Claim> Claims => Set<Claim>();
    public DbSet<Document> Documents => Set<Document>();
    public DbSet<StageTransition> StageTransitions => Set<StageTransition>();

    protected override void OnModelCreating(ModelBuilder mb) {
        mb.Entity<Claim>()
          .HasMany(c => c.Documents).WithOne(d => d.Claim).HasForeignKey(d => d.ClaimId);
        mb.Entity<Claim>()
          .HasMany(c => c.History).WithOne(h => h.Claim).HasForeignKey(h => h.ClaimId);

        // store enums as ints
        mb.Entity<Claim>().Property(c => c.Stage).HasConversion<int>();
        mb.Entity<StageTransition>().Property(s => s.From).HasConversion<int>();
        mb.Entity<StageTransition>().Property(s => s.To).HasConversion<int>();
    }
}

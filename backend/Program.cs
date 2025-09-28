// Program.cs
using System.Reflection;
using System.Text.Json.Serialization;
using System.Collections.Generic;
using ClaimsApi.Data;       // DbContext
using ClaimsApi.Models;     // Claim, ClaimStage
using ClaimsApi.Services;   // IWorkflowService, WorkflowService
using ClaimsApi.Workers;    // IFraudQueue, FraudQueue, FraudCheckWorker
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi.Models;
using Amazon;
using Amazon.S3;

var builder = WebApplication.CreateBuilder(args);

// ---------------- Services / DI ----------------
builder.Services.AddDbContext<ClaimsDbContext>(opt =>
    opt.UseSqlite(builder.Configuration.GetConnectionString("ClaimsDb") ?? "Data Source=claims.db"));

builder.Services.AddScoped<IWorkflowService, WorkflowService>();
builder.Services.AddSingleton<IFraudQueue, FraudQueue>();
builder.Services.AddHostedService<FraudCheckWorker>();
builder.Services.AddMediatR(typeof(Program));

builder.Services.AddControllers().AddJsonOptions(o =>
{
    o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
    o.JsonSerializerOptions.ReferenceHandler = ReferenceHandler.IgnoreCycles; 
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Claims API",
        Version = "v1",
        Description = "Workflowed claims with EF Core, domain events, and background fraud scoring."
    });

    var xml = Path.Combine(AppContext.BaseDirectory, $"{Assembly.GetExecutingAssembly().GetName().Name}.xml");
    if (File.Exists(xml)) c.IncludeXmlComments(xml);
});

var region = builder.Configuration["Aws:Region"] ?? "eu-north-1";
builder.Services.AddSingleton<IAmazonS3>(
    _ => new AmazonS3Client(RegionEndpoint.GetBySystemName(region)));

// CORS for Vite frontend
builder.Services.AddCors(o => o.AddPolicy("frontend", p =>
    p.WithOrigins("http://localhost:5173", "http://localhost:5174")
     .AllowAnyHeader()
     .AllowAnyMethod()));

// ---------------- Build app ----------------
var app = builder.Build();

app.UseCors("frontend");

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.MapControllers();

// Simple health probe
app.MapGet("/health", () => Results.Ok(new { status = "ok", timeUtc = DateTime.UtcNow }));

// ---------------- Migrate & Seed (AFTER app is built) ----------------
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ClaimsDbContext>();
    db.Database.Migrate();

    // Backfill any legacy CreatedAt that has default/min value
    var cutoff = new DateTime(2000, 1, 1);
    var legacy = db.Claims.Where(c => c.CreatedAt < cutoff).ToList();
    if (legacy.Count > 0)
    {
        var now = DateTime.UtcNow;
        for (int i = 0; i < legacy.Count; i++)
            legacy[i].CreatedAt = now.AddDays(-(i % 7));
        db.SaveChanges();
    }

    // Backfill ClosedAt for claims already in a closed-ish stage but with null ClosedAt
    var rnd = new Random(42);
    var toClose = db.Claims
        .Where(c => c.ClosedAt == null &&
               (c.Stage == ClaimStage.CaseClosure || c.Stage == ClaimStage.SettlementProcessing))
        .ToList();

    if (toClose.Count > 0)
    {
        var now = DateTime.UtcNow;
        foreach (var c in toClose)
        {
            var created = c.CreatedAt < cutoff ? now.AddDays(-rnd.Next(5, 30)) : c.CreatedAt;
            c.CreatedAt = created;
            c.ClosedAt  = created.AddDays(rnd.Next(1, 20)); // 1–20 day cycle time
        }
        db.SaveChanges();
    }

    // Seed only if empty
    if (!db.Claims.Any())
    {
        var now = DateTime.UtcNow;
        db.Claims.AddRange(
            new Claim { PolicyHolder = "Ava Patel", PolicyNumber = "AV-00123",
                        Stage = ClaimStage.CaseClosure,
                        CreatedAt = now.AddDays(-7), ClosedAt = now.AddDays(-2) },

            new Claim { PolicyHolder = "Ben Smith",  PolicyNumber = "AV-00456",
                        Stage = ClaimStage.PreliminaryReview,
                        CreatedAt = now.AddDays(-5) },

            new Claim { PolicyHolder = "J Li",       PolicyNumber = "JL-10001",
                        Stage = ClaimStage.DocumentCollection,
                        CreatedAt = now.AddDays(-4) },

            new Claim { PolicyHolder = "M Khan",     PolicyNumber = "MK-10002",
                        Stage = ClaimStage.FraudCheck,
                        CreatedAt = now.AddDays(-3) },

            new Claim { PolicyHolder = "S Green",    PolicyNumber = "SG-10003",
                        Stage = ClaimStage.SettlementProcessing,
                        CreatedAt = now.AddDays(-1) }
        );
        db.SaveChanges();
    }

    const int targetSampleClaims = 250;
    var currentCount = db.Claims.Count();
    if (app.Environment.IsDevelopment() && currentCount < targetSampleClaims)
    {
        var stages = Enum.GetValues<ClaimStage>();
        var firstNames = new[] { "Alex", "Taylor", "Jordan", "Riley", "Morgan", "Avery", "Jamie", "Casey", "Rowan", "Skyler", "Harper", "Phoenix" };
        var lastNames = new[] { "Patel", "Garcia", "Nguyen", "Smith", "Khan", "Okafor", "Ibrahim", "Chen", "Lopez", "Dubois", "Silva", "Nakamura", "Ivanov" };

        for (int i = currentCount; i < targetSampleClaims; i++)
        {
            var created = DateTime.UtcNow.Date.AddDays(-rnd.Next(0, 365)).AddHours(rnd.Next(0, 24));
            var stage = stages[rnd.Next(stages.Length)];
            var holder = $"{firstNames[rnd.Next(firstNames.Length)]} {lastNames[rnd.Next(lastNames.Length)]}";
            var policy = $"DEMO-{i + 1000:00000}";

            var claim = new Claim
            {
                PolicyHolder = holder,
                PolicyNumber = policy,
                Stage = stage,
                Status = stage is ClaimStage.CaseClosure or ClaimStage.SettlementProcessing ? "Closed" : "Open",
                CreatedAt = created,
                LastUpdatedUtc = created.AddHours(rnd.Next(8, 240)),
                FraudScore = stage == ClaimStage.FraudCheck ? (decimal)Math.Round(rnd.NextDouble() * 0.8 + 0.1, 2) : null
            };

            if (claim.LastUpdatedUtc < claim.CreatedAt)
                claim.LastUpdatedUtc = claim.CreatedAt.AddHours(1);

            if (stage is ClaimStage.SettlementProcessing or ClaimStage.CaseClosure)
            {
                var close = claim.CreatedAt.AddDays(rnd.Next(2, 60));
                if (close > DateTime.UtcNow)
                    close = DateTime.UtcNow.AddDays(-rnd.Next(0, 3));
                claim.ClosedAt = close;
                claim.LastUpdatedUtc = close.AddHours(rnd.Next(1, 36));
            }

            if (claim.LastUpdatedUtc > DateTime.UtcNow)
                claim.LastUpdatedUtc = DateTime.UtcNow.AddMinutes(-rnd.Next(10, 600));

            db.Claims.Add(claim);
        }

        db.SaveChanges();
    }
}

app.Run();






// Program.cs
using System.Reflection;
using System.Text.Json.Serialization;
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
}

app.Run();

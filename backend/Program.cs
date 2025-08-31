using System.Reflection;
using System.Text.Json.Serialization;
using ClaimsApi.Data;
using ClaimsApi.Services;
using ClaimsApi.Workers;
using MediatR;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// SQLite persistence (reads from connection string if present)
builder.Services.AddDbContext<ClaimsDbContext>(o =>
    o.UseSqlite(builder.Configuration.GetConnectionString("ClaimsDb") ?? "Data Source=claims.db"));

// DI
builder.Services.AddScoped<IWorkflowService, WorkflowService>();
builder.Services.AddSingleton<IFraudQueue, FraudQueue>();
builder.Services.AddHostedService<FraudCheckWorker>();
builder.Services.AddMediatR(typeof(Program));

// Web API
builder.Services.AddControllers().AddJsonOptions(o =>
{
    o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    o.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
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

    // Pull in XML comments if enabled in the .csproj (optional)
    var xml = Path.Combine(AppContext.BaseDirectory, $"{Assembly.GetExecutingAssembly().GetName().Name}.xml");
    if (File.Exists(xml))
        c.IncludeXmlComments(xml);
});

// CORS for Vite frontend
builder.Services.AddCors(o => o.AddPolicy("frontend", p =>
    p.WithOrigins("http://localhost:5173","http://localhost:5174").AllowAnyHeader().AllowAnyMethod()));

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

// Ensure DB & seed a couple of rows
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<ClaimsDbContext>();
    db.Database.Migrate();
    if (!db.Claims.Any())
    {
        db.Claims.AddRange(
            new ClaimsApi.Models.Claim { PolicyHolder = "Ava Patel", PolicyNumber = "AV-00123" },
            new ClaimsApi.Models.Claim { PolicyHolder = "Ben Smith", PolicyNumber = "AV-00456", Stage = ClaimsApi.Models.ClaimStage.PreliminaryReview }
        );
        db.SaveChanges();
    }
}

app.Run();

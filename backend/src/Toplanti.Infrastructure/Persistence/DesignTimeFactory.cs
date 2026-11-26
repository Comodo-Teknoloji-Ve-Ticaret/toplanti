using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Toplanti.Infrastructure.Persistence;

/// <summary>"dotnet ef migrations add" için: migration'lar SQL Server'a göre üretilir (yerel SQLite EnsureCreated kullanır).</summary>
public class DesignTimeFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args) => new(new DbContextOptionsBuilder<AppDbContext>()
        .UseSqlServer("Server=.;Database=tasarim;Trusted_Connection=True;TrustServerCertificate=True",
            sql => sql.MigrationsHistoryTable(AppDbContext.MigrationsTable))
        .Options);
}

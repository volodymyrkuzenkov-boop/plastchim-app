using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Plastchim.Api.Core.Data.Migrations
{
    /// <inheritdoc />
    public partial class ReportSheetKinds : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "chart",
                table: "report_sheets",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "kind",
                table: "report_sheets",
                type: "nvarchar(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "pivot");

            migrationBuilder.AddCheckConstraint(
                name: "ck_report_sheets_chart",
                table: "report_sheets",
                sql: "chart IS NULL OR ISJSON(chart) = 1");

            migrationBuilder.AddCheckConstraint(
                name: "ck_report_sheets_kind",
                table: "report_sheets",
                sql: "kind IN ('pivot', 'chart')");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "ck_report_sheets_chart",
                table: "report_sheets");

            migrationBuilder.DropCheckConstraint(
                name: "ck_report_sheets_kind",
                table: "report_sheets");

            migrationBuilder.DropColumn(
                name: "chart",
                table: "report_sheets");

            migrationBuilder.DropColumn(
                name: "kind",
                table: "report_sheets");
        }
    }
}

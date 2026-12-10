using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Plastchim.Api.Core.Data.Migrations
{
    /// <inheritdoc />
    public partial class Reports : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "report_folders",
                columns: table => new
                {
                    id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    owner_id = table.Column<int>(type: "int", nullable: false),
                    parent_id = table.Column<int>(type: "int", nullable: true),
                    name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    sort_order = table.Column<int>(type: "int", nullable: false, defaultValue: 0),
                    created_at = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_report_folders", x => x.id);
                    table.ForeignKey(
                        name: "FK_report_folders_report_folders_parent_id",
                        column: x => x.parent_id,
                        principalTable: "report_folders",
                        principalColumn: "id");
                    table.ForeignKey(
                        name: "FK_report_folders_users_owner_id",
                        column: x => x.owner_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "reports",
                columns: table => new
                {
                    id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    owner_id = table.Column<int>(type: "int", nullable: false),
                    folder_id = table.Column<int>(type: "int", nullable: true),
                    name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    description = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    is_shared = table.Column<bool>(type: "bit", nullable: false, defaultValue: false),
                    created_at = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()"),
                    updated_at = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_reports", x => x.id);
                    table.ForeignKey(
                        name: "FK_reports_report_folders_folder_id",
                        column: x => x.folder_id,
                        principalTable: "report_folders",
                        principalColumn: "id");
                    table.ForeignKey(
                        name: "FK_reports_users_owner_id",
                        column: x => x.owner_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "report_shares",
                columns: table => new
                {
                    report_id = table.Column<int>(type: "int", nullable: false),
                    kind = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false),
                    target = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: false),
                    created_at = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_report_shares", x => new { x.report_id, x.kind, x.target });
                    table.CheckConstraint("ck_report_shares_kind", "kind IN ('user', 'department')");
                    table.ForeignKey(
                        name: "FK_report_shares_reports_report_id",
                        column: x => x.report_id,
                        principalTable: "reports",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "report_sheets",
                columns: table => new
                {
                    id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    report_id = table.Column<int>(type: "int", nullable: false),
                    name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    sort_order = table.Column<int>(type: "int", nullable: false, defaultValue: 0),
                    cube = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    layout = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    updated_at = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_report_sheets", x => x.id);
                    table.CheckConstraint("ck_report_sheets_layout", "layout IS NULL OR ISJSON(layout) = 1");
                    table.ForeignKey(
                        name: "FK_report_sheets_reports_report_id",
                        column: x => x.report_id,
                        principalTable: "reports",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "report_sheet_states",
                columns: table => new
                {
                    sheet_id = table.Column<int>(type: "int", nullable: false),
                    user_id = table.Column<int>(type: "int", nullable: false),
                    filters = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    updated_at = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_report_sheet_states", x => new { x.sheet_id, x.user_id });
                    table.CheckConstraint("ck_report_sheet_states_filters", "filters IS NULL OR ISJSON(filters) = 1");
                    table.ForeignKey(
                        name: "FK_report_sheet_states_report_sheets_sheet_id",
                        column: x => x.sheet_id,
                        principalTable: "report_sheets",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_report_sheet_states_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id");
                });

            migrationBuilder.CreateIndex(
                name: "ix_report_folders_owner_parent",
                table: "report_folders",
                columns: new[] { "owner_id", "parent_id" });

            migrationBuilder.CreateIndex(
                name: "IX_report_folders_parent_id",
                table: "report_folders",
                column: "parent_id");

            migrationBuilder.CreateIndex(
                name: "ix_report_shares_target",
                table: "report_shares",
                columns: new[] { "kind", "target" });

            migrationBuilder.CreateIndex(
                name: "IX_report_sheet_states_user_id",
                table: "report_sheet_states",
                column: "user_id");

            migrationBuilder.CreateIndex(
                name: "ix_report_sheets_report",
                table: "report_sheets",
                columns: new[] { "report_id", "sort_order" });

            migrationBuilder.CreateIndex(
                name: "IX_reports_folder_id",
                table: "reports",
                column: "folder_id");

            migrationBuilder.CreateIndex(
                name: "ix_reports_owner_folder",
                table: "reports",
                columns: new[] { "owner_id", "folder_id" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "report_shares");

            migrationBuilder.DropTable(
                name: "report_sheet_states");

            migrationBuilder.DropTable(
                name: "report_sheets");

            migrationBuilder.DropTable(
                name: "reports");

            migrationBuilder.DropTable(
                name: "report_folders");
        }
    }
}

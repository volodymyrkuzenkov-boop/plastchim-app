using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Plastchim.Api.Core.Data.Migrations
{
    /// <inheritdoc />
    public partial class Init : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "users",
                columns: table => new
                {
                    id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    login = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    display_name = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    department = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    email = table.Column<string>(type: "nvarchar(256)", maxLength: 256, nullable: true),
                    role = table.Column<string>(type: "nvarchar(20)", maxLength: 20, nullable: false, defaultValue: "user"),
                    is_active = table.Column<bool>(type: "bit", nullable: false, defaultValue: true),
                    note = table.Column<string>(type: "nvarchar(500)", maxLength: 500, nullable: true),
                    created_at = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()"),
                    last_login_at = table.Column<DateTime>(type: "datetime2", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_users", x => x.id);
                    table.CheckConstraint("ck_users_role", "role IN ('user', 'admin')");
                });

            migrationBuilder.CreateTable(
                name: "user_settings",
                columns: table => new
                {
                    user_id = table.Column<int>(type: "int", nullable: false),
                    theme = table.Column<string>(type: "nvarchar(10)", maxLength: 10, nullable: false, defaultValue: "system"),
                    language = table.Column<string>(type: "nvarchar(5)", maxLength: 5, nullable: false, defaultValue: "uk"),
                    time_zone = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false, defaultValue: "Europe/Kyiv"),
                    start_page = table.Column<string>(type: "nvarchar(200)", maxLength: 200, nullable: true),
                    sidebar_collapsed = table.Column<bool>(type: "bit", nullable: false, defaultValue: false),
                    page_size = table.Column<int>(type: "int", nullable: false, defaultValue: 50),
                    notifications_enabled = table.Column<bool>(type: "bit", nullable: false, defaultValue: true),
                    ai_model = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    extra = table.Column<string>(type: "nvarchar(max)", nullable: true),
                    updated_at = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "SYSUTCDATETIME()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_user_settings", x => x.user_id);
                    table.CheckConstraint("ck_user_settings_extra_json", "extra IS NULL OR ISJSON(extra) = 1");
                    table.CheckConstraint("ck_user_settings_page_size", "page_size BETWEEN 10 AND 1000");
                    table.CheckConstraint("ck_user_settings_theme", "theme IN ('system', 'light', 'dark')");
                    table.ForeignKey(
                        name: "FK_user_settings_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ux_users_login",
                table: "users",
                column: "login",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "user_settings");

            migrationBuilder.DropTable(
                name: "users");
        }
    }
}

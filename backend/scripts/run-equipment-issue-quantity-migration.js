const { Sequelize } = require("sequelize");
const sequelize = require("../config/db");
const migration = require("../migrations/20261226000000-equipment-issue-decimal-quantity");

async function runMigration() {
  try {
    await sequelize.authenticate();
    await migration.up(sequelize.getQueryInterface(), Sequelize);
    console.log("Equipment issue decimal quantity migration completed.");
  } catch (error) {
    console.error("Equipment issue decimal quantity migration failed:", error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

runMigration();

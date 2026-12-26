"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = "equipment_issue_records";
    const columns = await queryInterface.describeTable(table);
    const hasDecimalQuantity = (column) =>
      /^decimal\(12,3\)$/i.test(String(column?.type || "").replace(/\s/g, ""));

    if (!hasDecimalQuantity(columns.quantity)) {
      await queryInterface.changeColumn(table, "quantity", {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: false
      });
    }

    if (!hasDecimalQuantity(columns.return_equipment)) {
      await queryInterface.changeColumn(table, "return_equipment", {
        type: Sequelize.DECIMAL(12, 3),
        allowNull: true
      });
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn("equipment_issue_records", "return_equipment", {
      type: Sequelize.INTEGER,
      allowNull: true
    });

    await queryInterface.changeColumn("equipment_issue_records", "quantity", {
      type: Sequelize.INTEGER,
      allowNull: false
    });
  }
};

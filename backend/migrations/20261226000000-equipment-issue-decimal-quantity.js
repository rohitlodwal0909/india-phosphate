"use strict";

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn("equipment_issue_records", "quantity", {
      type: Sequelize.DECIMAL(12, 3),
      allowNull: false
    });

    await queryInterface.changeColumn("equipment_issue_records", "return_equipment", {
      type: Sequelize.DECIMAL(12, 3),
      allowNull: true
    });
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

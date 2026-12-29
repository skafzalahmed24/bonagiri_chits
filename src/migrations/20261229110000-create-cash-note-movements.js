'use strict';

/**
 * Tester sheet row 132: the notes the company holds must move with every cash entry. One row per change of a CASH
 * account: which entry, how much (+ in, - out) and, when the office typed them, how many notes of each value.
 * Rows are only ever added: an edit or a cancellation adds the opposite row, so a cash count saved in between stays right.
 * Additive: a new table, nothing existing is touched. Run BEFORE the code that writes it.
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = (await queryInterface.showAllTables()).map((t) => (typeof t === 'string' ? t : t.tableName));
    if (tables.includes('cash_note_movements')) return;
    await queryInterface.createTable('cash_note_movements', {
      id: { type: Sequelize.INTEGER, autoIncrement: true, primaryKey: true },
      company_id: { type: Sequelize.UUID, allowNull: false },
      account_id: { type: Sequelize.INTEGER, allowNull: true },
      source_type: { type: Sequelize.STRING(30), allowNull: false },
      source_id: { type: Sequelize.STRING(64), allowNull: false },
      movement_date: { type: Sequelize.DATEONLY, allowNull: false },
      amount: { type: Sequelize.DECIMAL(15, 2), allowNull: false, comment: '+ cash in, - cash out' },
      notes: { type: Sequelize.JSONB, allowNull: true, comment: '{"500": 2, "coins": 3.5}, signed like amount; NULL = no note counts given' },
      created_by_name: { type: Sequelize.STRING, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    await queryInterface.addIndex('cash_note_movements', ['company_id', 'created_at'], { name: 'idx_cash_note_movements_company_created' });
    await queryInterface.addIndex('cash_note_movements', ['source_type', 'source_id'], { name: 'idx_cash_note_movements_source' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('cash_note_movements');
  },
};

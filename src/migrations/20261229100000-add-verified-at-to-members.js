'use strict';

/**
 * Tester sheet row 123: how long a member has been with the company counts from the day they were verified.
 * NULL = verified before this column existed (the screens then count from the registration date) or not verified yet.
 * Additive: one nullable column, no index. Run BEFORE the code that reads or writes it.
 * @type {import('sequelize-cli').Migration}
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('member');
    if (!table.verified_at) {
      await queryInterface.addColumn('member', 'verified_at', {
        type: Sequelize.DATE,
        allowNull: true,
        comment: 'When the member was verified; NULL = verified before this was stored, or not verified',
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('member');
    if (table.verified_at) await queryInterface.removeColumn('member', 'verified_at');
  },
};

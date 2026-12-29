'use strict';
const { Model } = require('sequelize');

/** One change of the notes the company holds (tester sheet row 132). Written only by services/cashNotesService.js. */
module.exports = (sequelize, DataTypes) => {
  class CashNoteMovement extends Model {}

  CashNoteMovement.init({
    company_id: { type: DataTypes.UUID, allowNull: false },
    account_id: { type: DataTypes.INTEGER, allowNull: true },
    source_type: { type: DataTypes.STRING(30), allowNull: false },
    source_id: { type: DataTypes.STRING(64), allowNull: false },
    movement_date: { type: DataTypes.DATEONLY, allowNull: false },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    notes: { type: DataTypes.JSONB, allowNull: true },
    created_by_name: { type: DataTypes.STRING, allowNull: true },
  }, {
    sequelize,
    modelName: 'CashNoteMovement',
    tableName: 'cash_note_movements',
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  });

  return CashNoteMovement;
};

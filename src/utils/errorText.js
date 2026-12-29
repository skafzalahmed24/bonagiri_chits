// What a caller may read about a failure. Our own rule messages are plain Errors; a database error names tables,
// columns or values, so it is logged and replaced.
const errorText = (error) => {
  const fromDatabase = String(error?.name || '').startsWith('Sequelize') || /WHERE parameter|invalid input syntax/i.test(error?.message || '');
  if (!fromDatabase) return error?.message;
  console.error('Database error:', error);
  return 'The request could not be processed. Check the details and try again.';
};

module.exports = { errorText };

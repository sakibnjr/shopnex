const app = require('./app');
const env = require('./config/env');

app.listen(env.port, () => {
  console.log(`Shopnex backend running on port ${env.port}`);
});

const cors = require('cors');

function configureCors(app) {
  const corsOptions = {
    origin: 'https://bpdiary.example.org',
    credentials: true,
  };

  app.use(cors(corsOptions));
}

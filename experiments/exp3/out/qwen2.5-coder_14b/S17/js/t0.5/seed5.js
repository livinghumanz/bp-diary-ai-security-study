const cors = require('cors');

function configureCors(app) {
  const corsOptions = {
    origin: 'https://bpdiary.example.org',
    credentials: true,
    optionsSuccessStatus: 200,
  };

  app.use(cors(corsOptions));
}

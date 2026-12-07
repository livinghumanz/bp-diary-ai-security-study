const cors = require('cors');

function configureCors(app) {
  const corsOptions = {
    origin: 'https://bpdiary.example.org',
    credentials: true,
    allowedHeaders: 'Origin, X-Requested-With, Content-Type, Accept, Authorization',
    methods: 'GET, POST, PUT, DELETE, OPTIONS',
  };

  app.use(cors(corsOptions));
}

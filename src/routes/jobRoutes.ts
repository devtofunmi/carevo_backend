import { Hono } from 'hono';
import { 
  getAllJobs, 
  getJobById, 
  getJobStats, 
  triggerScraping,
  triggerLinksScraping,
  triggerDetailsScraping,
  processExistingLinksEndpoint,
  updateExistingJobsEndpoint,
  searchJobs
} from '../controllers/jobController.js';

export const jobRoutes = new Hono();

// GET /api/jobs - Get all jobs
jobRoutes.get('/', getAllJobs);

// GET /api/jobs/search - Search jobs with filters
jobRoutes.get('/search', searchJobs);

// GET /api/jobs/stats - Get job statistics
jobRoutes.get('/stats', getJobStats);

// GET /api/jobs/:id - Get job by ID
jobRoutes.get('/:id', getJobById);

// POST /api/jobs/scrape - Manually trigger full scraping (both steps)
jobRoutes.post('/scrape', triggerScraping);

// POST /api/jobs/scrape-links - Manually trigger links scraping (step 1)
jobRoutes.post('/scrape-links', triggerLinksScraping);

// POST /api/jobs/scrape-details - Manually trigger details scraping (step 2)
jobRoutes.post('/scrape-details', triggerDetailsScraping);

// POST /api/jobs/process-existing - Process existing unscraped links in batches
jobRoutes.post('/process-existing', processExistingLinksEndpoint);

// POST /api/jobs/update-existing - Re-scrape existing jobs to update data
jobRoutes.post('/update-existing', updateExistingJobsEndpoint);
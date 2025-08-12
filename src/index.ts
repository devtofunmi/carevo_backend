import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import cron from 'node-cron';
import dotenv from 'dotenv';
import { jobRoutes } from './routes/jobRoutes.js';
import { startJobScraping } from './controllers/jobController.js';

dotenv.config();

const app = new Hono();

// Routes
app.route('/api/jobs', jobRoutes);

app.get('/', (c) => {
  return c.json({ message: 'RemoteOK Job Scraper API' });
});

// Start cron job - runs every hour
cron.schedule('0 * * * *', async () => {
  console.log('🕐 Starting scheduled job scraping...');
  try {
    // Full scraping process: new links + all existing unscraped links
    await startJobScraping();
    console.log('✅ Scheduled job scraping completed');
  } catch (error) {
    console.error('❌ Error in scheduled job scraping:', error);
  }
});

// Additional cron job - process existing links every 15 minutes (smaller batches)
cron.schedule('*/15 * * * *', async () => {
  console.log('🔄 Processing existing unscraped links...');
  try {
    const { processExistingLinks } = await import('./controllers/jobController.js');
    const result = await processExistingLinks(3); // Process 3 links every 15 minutes
    
    if (result.remainingCount > 0) {
      console.log(`⏳ Processed ${result.processedCount} links. ${result.remainingCount} remaining.`);
    } else {
      console.log('✅ All links have been processed!');
    }
  } catch (error) {
    console.error('❌ Error in processing existing links:', error);
  }
});

// Additional cron job - update existing jobs every 30 minutes
cron.schedule('*/30 * * * *', async () => {
  console.log('🔄 Updating existing jobs...');
  try {
    const { updateExistingJobs } = await import('./controllers/jobController.js');
    const result = await updateExistingJobs(2); // Update 2 jobs every 30 minutes
    
    if (result.updatedCount > 0) {
      console.log(`⏳ Updated ${result.updatedCount} jobs.`);
    } else {
      console.log('✅ All jobs are up to date!');
    }
  } catch (error) {
    console.error('❌ Error in updating existing jobs:', error);
  }
});

const port = process.env.PORT || 3000;

console.log(`Server is running on port ${port}`);
console.log('Job scraping cron job scheduled to run every hour');

serve({
  fetch: app.fetch,
  port: Number(port),
});
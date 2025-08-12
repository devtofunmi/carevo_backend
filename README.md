# RemoteOK Job Scraper

A Node.js application that scrapes job listings from RemoteOK.com using Puppeteer, stores them in a PostgreSQL database, and provides a REST API to access the data. The application runs as a background cron job to automatically fetch new jobs.

## Features

- 🕷️ Web scraping with Puppeteer
- 📅 Automated cron job scheduling (runs every hour)
- 🗄️ PostgreSQL database with Prisma ORM
- 🚀 REST API with Hono framework
- 🔄 Duplicate detection (skips existing job links)
- 📊 Job statistics and analytics
- 🏗️ Clean architecture with controllers, services, and routes

## Project Structure

```
src/
├── controllers/
│   └── jobController.ts    # Business logic for job operations
├── routes/
│   └── jobRoutes.ts       # API route definitions
├── services/
│   ├── scraperService.ts  # Web scraping logic
│   └── databaseService.ts # Database operations
└── index.ts              # Application entry point

prisma/
└── schema.prisma         # Database schema
```

## Setup Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up your database:**
   - Make sure your PostgreSQL database is running
   - Update the `DATABASE_URL` in your `.env` file

3. **Generate Prisma client and push schema:**
   ```bash
   npm run db:generate
   npm run db:push
   ```

4. **Start the application:**
   ```bash
   npm run dev
   ```

## API Endpoints

- `GET /` - Health check
- `GET /api/jobs` - Get all jobs
- `GET /api/jobs/search` - Search jobs with filters
- `GET /api/jobs/:id` - Get job by ID
- `GET /api/jobs/stats` - Get job statistics
- `POST /api/jobs/scrape` - Manually trigger full scraping (both steps)
- `POST /api/jobs/scrape-links` - Manually trigger links scraping (step 1 only)
- `POST /api/jobs/scrape-details` - Manually trigger details scraping (step 2 only)
- `POST /api/jobs/process-existing` - Process existing unscraped links in batches (optional ?batch=5 parameter)
- `POST /api/jobs/update-existing` - Re-scrape existing jobs to extract application fields (optional ?batch=5 parameter)
- `POST /api/jobs/update-all` - Bulk update ALL existing jobs with form fields (processes all jobs)
- `GET /api/jobs/forms` - Get jobs with extracted application forms

### Search Parameters

Use `/api/jobs/search` with query parameters:
- `company` - Filter by company name
- `work_location_type` - Filter by location type (remote, hybrid, etc.)
- `tags` - Filter by tags (comma-separated)
- `required_fields` - Filter by required skills (comma-separated)
- `salary` - Filter by salary information
- `job_type` - Filter by job type (full-time, part-time, contract, etc.)
- `experience_level` - Filter by experience level (junior, senior, mid-level, etc.)
- `benefits` - Filter by benefits (comma-separated)

Example: `/api/jobs/search?company=google&tags=javascript,react&work_location_type=remote&job_type=full-time&experience_level=senior`

## Cron Jobs

The application runs two automated cron jobs:

1. **Main Scraping Job** - `0 * * * *` (every hour at minute 0)
   - Scrapes new job links from RemoteOK.com
   - Processes ALL unscraped links (new + existing)

2. **Continuous Processing Job** - `*/15 * * * *` (every 15 minutes)
   - Processes existing unscraped links in small batches (3 links)
   - Ensures continuous progress on the backlog

3. **Application Fields Update Job** - `*/30 * * * *` (every 30 minutes)
   - Re-scrapes existing jobs to extract application fields
   - Updates jobs with requirements, benefits, job type, etc.
   - Processes 2 jobs per batch to avoid rate limiting

This ensures that:
- New jobs are discovered every hour
- Existing unscraped links are continuously processed
- All jobs get enhanced with application fields
- The system makes steady progress even with large backlogs

## Environment Variables

Create a `.env` file with:

```
DATABASE_URL="your_postgresql_connection_string"
PORT=3000
```

## How It Works

1. **Scraping Process:**
   - Fetches job links from RemoteOK.com
   - For each link, checks if it already exists in the database
   - If new, scrapes detailed job information
   - Saves to database with duplicate prevention

2. **Background Processing:**
   - Cron job runs automatically every hour
   - Processes jobs with rate limiting to avoid being blocked
   - Logs progress and statistics

3. **API Access:**
   - REST API provides access to scraped data
   - Includes job statistics and search capabilities
   - Manual scraping trigger for testing

## Development

- `npm run dev` - Start development server with hot reload
- `npm run build` - Build for production
- `npm start` - Start production server
- `npm run db:generate` - Generate Prisma client
- `npm run db:push` - Push schema changes to database
import { Context } from "hono";
import { ScraperService } from "../services/scraperService.js";
import { DatabaseService } from "../services/databaseService.js";

const scraperService = new ScraperService();
const databaseService = new DatabaseService();

// 🔗 STEP 1: Scrape and store job links ONLY
export async function scrapeJobLinks() {
  try {
    await databaseService.connect();

    console.log("🔗 STEP 1: Starting job links scraping...");
    const links = await scraperService.scrapeJobLinks();
    console.log(`📋 Found ${links.length} job links from RemoteOK`);

    let newLinksCount = 0;
    let skippedLinksCount = 0;

    for (const link of links) {
      try {
        // Check if link already exists in database
        const exists = await databaseService.jobLinkExists(link);

        if (exists) {
          console.log(`⏭️  Link already exists, skipping: ${link}`);
          skippedLinksCount++;
          continue;
        }

        console.log(`💾 Saving new job link: ${link}`);
        await databaseService.createJobLink(link);
        newLinksCount++;

        // Add small delay to avoid rate limiting
        await new Promise((resolve) => setTimeout(resolve, 500));
      } catch (error) {
        console.error(`❌ Error processing link ${link}:`, error);
      }
    }

    console.log(
      `✅ STEP 1 COMPLETE - Links: ${newLinksCount} new, ${skippedLinksCount} skipped`
    );
    return { newLinksCount, skippedLinksCount, totalProcessed: links.length };
  } catch (error) {
    console.error("❌ Error in job links scraping process:", error);
    throw error;
  } finally {
    await scraperService.closeBrowser();
    await databaseService.disconnect();
  }
}

// 📋 STEP 2: Scrape each link and extract FORM FIELDS
export async function scrapeJobDetails() {
  try {
    await databaseService.connect();

    console.log("📋 STEP 2: Starting job details and form fields scraping...");
    const unscrapedLinks = await databaseService.getUnscrapedJobLinks();
    console.log(`🔍 Found ${unscrapedLinks.length} unscraped job links`);

    let newJobsCount = 0;
    let failedJobsCount = 0;
    let formsFoundCount = 0;

    for (const jobLink of unscrapedLinks) {
      try {
        // Check if job details already exist
        const exists = await databaseService.jobExists(jobLink.link);

        if (exists) {
          console.log(
            `✅ Job already exists, marking link as scraped: ${jobLink.link}`
          );
          await databaseService.markJobLinkAsScraped(jobLink.link);
          continue;
        }

        console.log(`🕷️  Scraping job and form fields: ${jobLink.link}`);
        const jobDetails = await scraperService.scrapeJobDetails(jobLink.link);

        if (jobDetails) {
          await databaseService.createJob(jobDetails);
          await databaseService.markJobLinkAsScraped(jobLink.link);
          newJobsCount++;
          
          // Track form extraction success
          if (jobDetails.has_application_form || jobDetails.application_url || jobDetails.application_email) {
            formsFoundCount++;
            console.log(
              `✅ Job saved with form data: ${jobDetails.title || "Unknown"} - Form: ${jobDetails.has_application_form ? 'YES' : 'NO'}, URL: ${jobDetails.application_url ? 'YES' : 'NO'}, Email: ${jobDetails.application_email ? 'YES' : 'NO'}`
            );
          } else {
            console.log(
              `⚠️  Job saved but no form data found: ${jobDetails.title || "Unknown"}`
            );
          }
        } else {
          failedJobsCount++;
          console.log(`❌ Failed to scrape job details: ${jobLink.link}`);
          // Still mark as scraped to avoid infinite retries
          await databaseService.markJobLinkAsScraped(jobLink.link);
        }

        // Add delay to avoid being blocked
        await new Promise((resolve) => setTimeout(resolve, 3000));
      } catch (error) {
        console.error(`❌ Error processing job details ${jobLink.link}:`, error);
        failedJobsCount++;
        // Mark as scraped to avoid infinite retries
        await databaseService.markJobLinkAsScraped(jobLink.link);
      }
    }

    console.log(
      `✅ STEP 2 COMPLETE - Jobs: ${newJobsCount} new, ${failedJobsCount} failed, ${formsFoundCount} with forms`
    );
    return {
      newJobsCount,
      failedJobsCount,
      formsFoundCount,
      totalProcessed: unscrapedLinks.length,
    };
  } catch (error) {
    console.error("❌ Error in job details scraping process:", error);
    throw error;
  } finally {
    await scraperService.closeBrowser();
    await databaseService.disconnect();
  }
}

// Combined function for full scraping process
export async function startJobScraping() {
  try {
    console.log("Starting full job scraping process...");

    // Step 1: Scrape new job links from RemoteOK
    console.log("🔗 Step 1: Scraping new job links...");
    const linksResult = await scrapeJobLinks();

    // Step 2: Scrape job details from ALL unscraped links (new + existing)
    console.log("📄 Step 2: Scraping job details from all unscraped links...");
    const detailsResult = await scrapeJobDetails();

    return {
      step1: linksResult,
      step2: detailsResult,
      summary: {
        newLinks: linksResult.newLinksCount,
        newJobs: detailsResult.newJobsCount,
        totalLinksProcessed: linksResult.totalProcessed,
        totalDetailsProcessed: detailsResult.totalProcessed,
      },
    };
  } catch (error) {
    console.error("Error in full job scraping process:", error);
    throw error;
  }
}

// Continuous scraping function for processing existing links in batches
export async function processExistingLinks(batchSize: number = 5) {
  try {
    await databaseService.connect();

    console.log(
      `🔄 Processing existing unscraped links (batch size: ${batchSize})...`
    );
    const unscrapedLinks = await databaseService.getUnscrapedJobLinks();

    if (unscrapedLinks.length === 0) {
      console.log(
        "✅ No unscraped links found. All links have been processed!"
      );
      return { processedCount: 0, remainingCount: 0 };
    }

    console.log(
      `Found ${
        unscrapedLinks.length
      } unscraped links. Processing first ${Math.min(
        batchSize,
        unscrapedLinks.length
      )}...`
    );

    let processedCount = 0;
    const linksToProcess = unscrapedLinks.slice(0, batchSize);

    for (const jobLink of linksToProcess) {
      try {
        // Check if job details already exist
        const exists = await databaseService.jobExists(jobLink.link);

        if (exists) {
          console.log(
            `✓ Job details already exist, marking as scraped: ${jobLink.link}`
          );
          await databaseService.markJobLinkAsScraped(jobLink.link);
          processedCount++;
          continue;
        }

        console.log(`🔍 Scraping job details: ${jobLink.link}`);
        const jobDetails = await scraperService.scrapeJobDetails(jobLink.link);

        if (jobDetails) {
          await databaseService.createJob(jobDetails);
          await databaseService.markJobLinkAsScraped(jobLink.link);
          processedCount++;
          console.log(
            `✅ Successfully saved job: ${jobDetails.title || "Unknown"}`
          );
        } else {
          console.log(`❌ Failed to scrape job details: ${jobLink.link}`);
          // Mark as scraped even if failed to avoid infinite retries
          await databaseService.markJobLinkAsScraped(jobLink.link);
        }

        // Add delay to avoid being blocked
        await new Promise((resolve) => setTimeout(resolve, 3000));
      } catch (error) {
        console.error(
          `❌ Error processing job details ${jobLink.link}:`,
          error
        );
        // Mark as scraped to avoid infinite retries
        await databaseService.markJobLinkAsScraped(jobLink.link);
      }
    }

    const remainingCount = unscrapedLinks.length - processedCount;
    console.log(
      `🎯 Batch completed. Processed: ${processedCount}, Remaining: ${remainingCount}`
    );

    return { processedCount, remainingCount };
  } catch (error) {
    console.error("Error in processing existing links:", error);
    throw error;
  } finally {
    await scraperService.closeBrowser();
    await databaseService.disconnect();
  }
}

export async function getAllJobs(c: Context) {
  try {
    await databaseService.connect();
    const jobs = await databaseService.getAllJobs();
    await databaseService.disconnect();

    return c.json({
      success: true,
      data: jobs,
      count: jobs.length,
    });
  } catch (error) {
    console.error("Error fetching jobs:", error);
    return c.json(
      {
        success: false,
        error: "Failed to fetch jobs",
      },
      500
    );
  }
}

export async function getJobById(c: Context) {
  try {
    const id = c.req.param("id");

    await databaseService.connect();
    const job = await databaseService.getJobById(id);
    await databaseService.disconnect();

    if (!job) {
      return c.json(
        {
          success: false,
          error: "Job not found",
        },
        404
      );
    }

    return c.json({
      success: true,
      data: job,
    });
  } catch (error) {
    console.error("Error fetching job:", error);
    return c.json(
      {
        success: false,
        error: "Failed to fetch job",
      },
      500
    );
  }
}

export async function getJobStats(c: Context) {
  try {
    await databaseService.connect();
    const stats = await databaseService.getJobStats();
    await databaseService.disconnect();

    return c.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error("Error fetching job stats:", error);
    return c.json(
      {
        success: false,
        error: "Failed to fetch job stats",
      },
      500
    );
  }
}

export async function triggerScraping(c: Context) {
  try {
    const result = await startJobScraping();

    return c.json({
      success: true,
      message: "Job scraping completed",
      data: result,
    });
  } catch (error) {
    console.error("Error triggering job scraping:", error);
    return c.json(
      {
        success: false,
        error: "Failed to trigger job scraping",
      },
      500
    );
  }
}

export async function triggerLinksScraping(c: Context) {
  try {
    const result = await scrapeJobLinks();

    return c.json({
      success: true,
      message: "Job links scraping completed",
      data: result,
    });
  } catch (error) {
    console.error("Error triggering links scraping:", error);
    return c.json(
      {
        success: false,
        error: "Failed to trigger links scraping",
      },
      500
    );
  }
}

export async function triggerDetailsScraping(c: Context) {
  try {
    const result = await scrapeJobDetails();

    return c.json({
      success: true,
      message: "Job details scraping completed",
      data: result,
    });
  } catch (error) {
    console.error("Error triggering details scraping:", error);
    return c.json(
      {
        success: false,
        error: "Failed to trigger details scraping",
      },
      500
    );
  }
}

export async function processExistingLinksEndpoint(c: Context) {
  try {
    const batchSize = parseInt(c.req.query("batch") || "5");
    const result = await processExistingLinks(batchSize);

    return c.json({
      success: true,
      message: "Existing links processing completed",
      data: result,
    });
  } catch (error) {
    console.error("Error processing existing links:", error);
    return c.json(
      {
        success: false,
        error: "Failed to process existing links",
      },
      500
    );
  }
}

// Simple function to update existing jobs with basic data
export async function updateExistingJobs(batchSize: number = 5) {
  try {
    await databaseService.connect();

    console.log(`🔄 Re-scraping existing jobs (batch size: ${batchSize})...`);

    // Get jobs that might need updates (simple approach)
    const existingJobs = await databaseService.getJobsNeedingUpdate(batchSize);

    if (existingJobs.length === 0) {
      console.log("✅ All existing jobs are up to date!");
      return { updatedCount: 0, remainingCount: 0 };
    }

    console.log(`Found ${existingJobs.length} jobs to update...`);

    let updatedCount = 0;

    for (const job of existingJobs) {
      try {
        console.log(`🔍 Re-scraping job: ${job.link}`);
        const updatedJobData = await scraperService.scrapeJobDetails(job.link);

        if (updatedJobData) {
          await databaseService.updateJob(job.id, updatedJobData);
          updatedCount++;
          console.log(
            `✅ Successfully updated job: ${updatedJobData.title || "Unknown"}`
          );
        } else {
          console.log(`❌ Failed to re-scrape job: ${job.link}`);
        }

        // Add delay to avoid being blocked
        await new Promise((resolve) => setTimeout(resolve, 3000));
      } catch (error) {
        console.error(`❌ Error updating job ${job.link}:`, error);
      }
    }

    console.log(`🎯 Batch completed. Updated: ${updatedCount}`);

    return { updatedCount, remainingCount: 0 };
  } catch (error) {
    console.error("Error in updating existing jobs:", error);
    throw error;
  } finally {
    await scraperService.closeBrowser();
    await databaseService.disconnect();
  }
}

export async function updateExistingJobsEndpoint(c: Context) {
  try {
    const batchSize = parseInt(c.req.query("batch") || "5");
    const result = await updateExistingJobs(batchSize);

    return c.json({
      success: true,
      message: "Existing jobs update completed",
      data: result,
    });
  } catch (error) {
    console.error("Error updating existing jobs:", error);
    return c.json(
      {
        success: false,
        error: "Failed to update existing jobs",
      },
      500
    );
  }
}

export async function searchJobs(c: Context) {
  try {
    const query = c.req.query();
    const filters = {
      company: query.company,
      work_location_type: query.work_location_type,
      tags: query.tags ? query.tags.split(",") : undefined,
      required_fields: query.required_fields
        ? query.required_fields.split(",")
        : undefined,
      salary: query.salary,
    };

    await databaseService.connect();
    const jobs = await databaseService.searchJobs(filters);
    await databaseService.disconnect();

    return c.json({
      success: true,
      data: jobs,
      count: jobs.length,
      filters: filters,
    });
  } catch (error) {
    console.error("Error searching jobs:", error);
    return c.json(
      {
        success: false,
        error: "Failed to search jobs",
      },
      500
    );
  }
}

// 📋 NEW: Get jobs with form fields
export async function getJobsWithForms(c: Context) {
  try {
    await databaseService.connect();
    
    const jobsWithForms = await databaseService.getJobsWithForms();
    const jobsWithApplicationUrls = await databaseService.getJobsWithApplicationUrls();
    const jobsWithApplicationEmails = await databaseService.getJobsWithApplicationEmails();
    
    await databaseService.disconnect();

    return c.json({
      success: true,
      data: {
        jobs_with_forms: jobsWithForms,
        jobs_with_application_urls: jobsWithApplicationUrls,
        jobs_with_application_emails: jobsWithApplicationEmails,
      },
      summary: {
        total_jobs_with_forms: jobsWithForms.length,
        total_jobs_with_urls: jobsWithApplicationUrls.length,
        total_jobs_with_emails: jobsWithApplicationEmails.length,
      }
    });
  } catch (error) {
    console.error("Error fetching jobs with forms:", error);
    return c.json(
      {
        success: false,
        error: "Failed to fetch jobs with forms",
      },
      500
    );
  }
}

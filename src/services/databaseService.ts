import { PrismaClient } from '@prisma/client';
import { withAccelerate } from '@prisma/extension-accelerate';
import { JobData } from './scraperService.js';

export class DatabaseService {
  private prisma: any;
  getJobsWithForms: any;
  getJobsWithApplicationUrls: any;
  getJobsWithApplicationEmails: any;

  constructor() {
    this.prisma = new PrismaClient().$extends(withAccelerate());
  }

  async connect() {
    try {
      await this.prisma.$connect();
      console.log('Database connected successfully');
    } catch (error) {
      console.error('Database connection failed:', error);
      throw error;
    }
  }

  async disconnect() {
    await this.prisma.$disconnect();
  }

  async jobLinkExists(link: string): Promise<boolean> {
    try {
      const jobLink = await this.prisma.jobLink.findUnique({
        where: { link }
      });
      return !!jobLink;
    } catch (error) {
      console.error('Error checking if job link exists:', error);
      return false;
    }
  }

  async jobExists(link: string): Promise<boolean> {
    try {
      const job = await this.prisma.job.findUnique({
        where: { link }
      });
      return !!job;
    } catch (error) {
      console.error('Error checking if job exists:', error);
      return false;
    }
  }

  async createJobLink(link: string) {
    try {
      const jobLink = await this.prisma.jobLink.create({
        data: { link }
      });
      return jobLink;
    } catch (error) {
      console.error('Error creating job link:', error);
      throw error;
    }
  }

  async getUnscrapedJobLinks() {
    try {
      return await this.prisma.jobLink.findMany({
        where: { scraped: false },
        orderBy: { createdAt: 'asc' }
      });
    } catch (error) {
      console.error('Error fetching unscraped job links:', error);
      throw error;
    }
  }

  async markJobLinkAsScraped(link: string) {
    try {
      await this.prisma.jobLink.update({
        where: { link },
        data: { scraped: true }
      });
    } catch (error) {
      console.error('Error marking job link as scraped:', error);
      throw error;
    }
  }

  async createJob(jobData: JobData) {
    try {
      const job = await this.prisma.job.create({
        data: {
          title: jobData.title,
          link: jobData.link,
          work_location_type: jobData.work_location_type || null,
          company: jobData.company,
          salary: jobData.salary || null,
          description: jobData.description || null,
          tags: jobData.tags,
          extra: jobData.extra || null,
          required_fields: jobData.required_fields
        }
      });
      return job;
    } catch (error) {
      console.error('Error creating job:', error);
      throw error;
    }
  }

  async getAllJobs() {
    try {
      return await this.prisma.job.findMany({
        orderBy: { createdAt: 'desc' }
      });
    } catch (error) {
      console.error('Error fetching jobs:', error);
      throw error;
    }
  }

  async getJobById(id: string) {
    try {
      return await this.prisma.job.findUnique({
        where: { id }
      });
    } catch (error) {
      console.error('Error fetching job by id:', error);
      throw error;
    }
  }

  async getJobStats() {
    try {
      const totalJobs = await this.prisma.job.count();
      const totalLinks = await this.prisma.jobLink.count();
      const unscrapedLinks = await this.prisma.jobLink.count({
        where: { scraped: false }
      });
      const recentJobs = await this.prisma.job.count({
        where: {
          createdAt: {
            gte: new Date(Date.now() - 24 * 60 * 60 * 1000) // Last 24 hours
          }
        }
      });
      
      return { 
        totalJobs, 
        totalLinks, 
        unscrapedLinks, 
        recentJobs,
        scrapingProgress: totalLinks > 0 ? Math.round(((totalLinks - unscrapedLinks) / totalLinks) * 100) : 0
      };
    } catch (error) {
      console.error('Error fetching job stats:', error);
      throw error;
    }
  }



  async getJobsNeedingUpdate(batchSize: number = 5) {
    try {
      return await this.prisma.job.findMany({
        where: {
          OR: [
            { description: null },
            { tags: { isEmpty: true } },
          ],
        },
        orderBy: { createdAt: "asc" },
        take: batchSize,
      });
    } catch (error) {
      console.error('Error fetching jobs needing update:', error);
      throw error;
    }
  }

  async updateJob(jobId: string, jobData: JobData) {
    try {
      const updatedJob = await this.prisma.job.update({
        where: { id: jobId },
        data: {
          title: jobData.title,
          work_location_type: jobData.work_location_type || null,
          company: jobData.company,
          salary: jobData.salary || null,
          description: jobData.description || null,
          tags: jobData.tags,
          extra: jobData.extra || null,
          required_fields: jobData.required_fields
        },
      });
      return updatedJob;
    } catch (error) {
      console.error('Error updating job:', error);
      throw error;
    }
  }

  async searchJobs(filters: {
    company?: string | undefined;
    work_location_type?: string | undefined;
    tags?: string[] | undefined;
    required_fields?: string[] | undefined;
    salary?: string | undefined;
  }) {
    try {
      const where: any = {};
      
      if (filters.company) {
        where.company = { contains: filters.company, mode: 'insensitive' };
      }
      
      if (filters.work_location_type) {
        where.work_location_type = { contains: filters.work_location_type, mode: 'insensitive' };
      }
      
      if (filters.tags && filters.tags.length > 0) {
        where.tags = { hasSome: filters.tags };
      }
      
      if (filters.required_fields && filters.required_fields.length > 0) {
        where.required_fields = { hasSome: filters.required_fields };
      }
      
      if (filters.salary) {
        where.salary = { contains: filters.salary, mode: 'insensitive' };
      }

      return await this.prisma.job.findMany({
        where,
        orderBy: { createdAt: 'desc' }
      });
    } catch (error) {
      console.error('Error searching jobs:', error);
      throw error;
    }
  }
}
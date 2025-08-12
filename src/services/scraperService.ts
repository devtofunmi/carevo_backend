import puppeteer from 'puppeteer';

export interface JobData {
  application_email: any;
  application_url: any;
  has_application_form: any;
  title: string;
  link: string;
  work_location_type?: string;
  company: string;
  salary?: string;
  description?: string;
  tags: string[];
  extra?: string;
  required_fields: string[];
}

export class ScraperService {
  private browser: any = null;

  async initBrowser() {
    if (!this.browser) {
      this.browser = await puppeteer.launch({ 
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });
    }
    return this.browser;
  }

  async closeBrowser() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  async scrapeJobLinks(): Promise<string[]> {
    const browser = await this.initBrowser();
    const page = await browser.newPage();

    try {
      await page.goto('https://remoteok.com', { 
        waitUntil: 'domcontentloaded',
        timeout: 30000
      });

      // Wait for the job board to load
      await page.waitForSelector('table#jobsboard', { timeout: 10000 });

      const jobLinks = await page.evaluate(() => {
        // Get all job rows (excluding header and ads)
        const jobRows = document.querySelectorAll('tr.job[data-id]');
        const links: string[] = [];
        
        jobRows.forEach(row => {
          // Look for the job title link within each row
          const titleLink = row.querySelector('td.company h2 a') || 
                           row.querySelector('td.company a') ||
                           row.querySelector('h2 a') ||
                           row.querySelector('a[href*="/remote-jobs/"]');
          
          if (titleLink) {
            const href = titleLink.getAttribute('href');
            if (href && href.includes('/remote-jobs/')) {
              links.push(href.startsWith('http') ? href : `https://remoteok.com${href}`);
            }
          }
        });
        
        return [...new Set(links)]; // Remove duplicates
      });

      console.log(`Found ${jobLinks.length} unique job links`);
      return jobLinks.slice(0, 10); // Limit to 10 for testing
    } catch (error) {
      console.error('Error scraping job links:', error);
      return [];
    } finally {
      await page.close();
    }
  }

  async scrapeJobDetails(url: string): Promise<JobData | null> {
    const browser = await this.initBrowser();
    const page = await browser.newPage();

    try {
      await page.goto(url, { 
        waitUntil: 'domcontentloaded',
        timeout: 30000
      });

      await page.waitForSelector('h1', { timeout: 10000 });

      const jobData = await page.evaluate(() => {
        // Extract the actual job title and company from the job description
        const bodyText = document.body.textContent || '';
        
        // Look for the pattern "Company is hiring a Job Title"
        let title = '';
        let company = '';
        
        const hiringMatch = bodyText.match(/(.+?)\s+is hiring a\s+(.+?)(?:\n|$)/i);
        if (hiringMatch) {
          company = hiringMatch[1].trim();
          title = hiringMatch[2].trim();
        }
        
        // If not found, try other patterns
        if (!title || !company) {
          // Look for job title after "Remote" in the content
          const remoteMatch = bodyText.match(/Remote\s+(.+?)(?:\n|$)/i);
          if (remoteMatch && remoteMatch[1] && !remoteMatch[1].includes('OK®')) {
            title = remoteMatch[1].trim();
          }
          
          // Look for company name at the beginning of job descriptions
          const lines = bodyText.split('\n').filter(line => line.trim().length > 0);
          for (const line of lines.slice(0, 10)) {
            if (line.includes('is hiring') || line.includes('looking for') || line.includes('seeking')) {
              const companyMatch = line.match(/^(.+?)\s+(?:is hiring|looking for|seeking)/i);
              if (companyMatch) {
                company = companyMatch[1].trim();
                break;
              }
            }
          }
        }
        
        // Clean up extracted data
        if (company) {
          company = company.replace(/Remote\s*OK®?/gi, '').trim();
          company = company.replace(/find a remote job.*$/gi, '').trim();
        }
        
        if (title) {
          title = title.replace(/Remote\s*OK®?/gi, '').trim();
        }
        
        // Fallback to DOM elements if extraction failed
        if (!title) {
          title = document.querySelector('h1')?.textContent?.trim() || '';
          title = title.replace(/Remote\s*OK®?/gi, '').trim();
        }
        
        if (!company) {
          company = document.querySelector('h2')?.textContent?.trim() || '';
          company = company.replace(/find a remote job.*$/gi, '').trim();
        }

        // Extract salary/location information
        let salary = document.querySelector('.location')?.textContent?.trim() || '';
        
        // Look for salary patterns in the text
        const salaryMatch = bodyText.match(/\$[\d,]+(?:\s*-\s*\$[\d,]+)?(?:\s*\/?\s*year)?/i) ||
                           bodyText.match(/€[\d,]+(?:\s*-\s*€[\d,]+)?/i) ||
                           bodyText.match(/£[\d,]+(?:\s*-\s*£[\d,]+)?/i) ||
                           bodyText.match(/\d+k\s*-\s*\d+k/i);
        
        if (salaryMatch && salaryMatch[0]) {
          salary = salaryMatch[0];
        }

        // Extract job description (get the main content)
        const description = document.body?.textContent?.trim() || '';
        
        // Extract work location type
        const work_location_type = 'remote'; // Default for RemoteOK
        
        // Extract tags from the page
        const tags = Array.from(document.querySelectorAll('.tags a, .tag, .skill'))
          .map(tag => tag.textContent?.trim() || '')
          .filter(tag => tag.length > 0 && tag.length < 50);

        // Extract required fields/skills from job description
        const descriptionText = description.toLowerCase();
        const required_fields = [];
        
        // Look for common requirements patterns
        const requirementPatterns = [
          /(\d+\+?\s*years?\s+(?:of\s+)?experience)/gi,
          /(bachelor'?s?\s+degree)/gi,
          /(master'?s?\s+degree)/gi,
          /(javascript|typescript|python|java|react|node\.?js|angular|vue)/gi,
          /(sql|nosql|mongodb|postgresql|mysql)/gi,
          /(aws|azure|gcp|docker|kubernetes)/gi,
          /(html|css|sass|less)/gi,
          /(git|github|gitlab)/gi,
          /(agile|scrum|kanban)/gi,
          /(rest|api|graphql)/gi
        ];
        
        requirementPatterns.forEach(pattern => {
          const matches = descriptionText.match(pattern);
          if (matches) {
            matches.forEach(match => {
              const skill = match.trim();
              if (skill.length > 2 && !required_fields.some(req => req.toLowerCase() === skill.toLowerCase())) {
                required_fields.push(skill);
              }
            });
          }
        });
        
        // Look for explicit requirements in structured content
        const reqElements = document.querySelectorAll('li, p');
        reqElements.forEach(element => {
          const text = element.textContent?.trim() || '';
          if (text.length > 10 && text.length < 100) {
            // Check if it looks like a requirement
            if (text.match(/experience|required|must|should|knowledge|skill|proficient|familiar/i)) {
              required_fields.push(text);
            }
          }
        });

        // Extract any extra information
        const extra = '';

        return { 
          title: title || 'Job Title Not Found', 
          link: window.location.href,
          work_location_type,
          company: company || 'Company Not Found', 
          salary: salary || null, 
          description, 
          tags: tags.length > 0 ? tags : [], 
          extra,
          required_fields: required_fields.slice(0, 10) // Limit to first 10 requirements
        };
      });

      return jobData;
    } catch (error) {
      console.error(`Error scraping job details for ${url}:`, error);
      return null;
    } finally {
      await page.close();
    }
  }
}
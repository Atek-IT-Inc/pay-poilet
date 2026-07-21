import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// USCIS API Configuration
const USCIS_CLIENT_ID = 'lQq2xkN25o7qGwPrXEdv4iyU4ocjxzKp'
const USCIS_CLIENT_SECRET = 'cashx99oXG8k0ZrG'
const USCIS_TOKEN_URL = 'https://api-int.uscis.gov/oauth/accesstoken'
// Correct USCIS Torch API endpoint for case status
const USCIS_CASE_STATUS_URL = 'https://api-int.uscis.gov/case-status'

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

interface CaseStatusResponse {
  // Support both possible response formats from USCIS API
  CaseStatusResponse?: {
    receiptNumber?: string;
    formType?: string;
    caseStatus?: string;
    dateOfReceipt?: string;
    lastUpdatedDate?: string;
    detailsEng?: {
      actionCode?: string;
      actionCodeText?: string;
      actionCodeDesc?: string;
      actionDate?: string;
    };
  };
  case_status?: {
    receiptNumber?: string;
    formType?: string;
    submittedDate?: string; // Format: "MM-DD-YYYY HH:mm:ss"
    modifiedDate?: string;  // Format: "MM-DD-YYYY HH:mm:ss"
    current_case_status_text_en?: string;
    receipt_number?: string;
    form_type?: string;
    date_of_receipt?: string;
    last_updated_date?: string;
  };
  error?: {
    message?: string;
    code?: string;
  };
}

interface CachedToken {
  access_token: string;
  expires_at: number;
}

// Get valid access token with caching
async function getValidAccessToken(supabase: any): Promise<string> {
  try {
    // Check if we have a cached valid token
    const { data: cachedToken } = await supabase
      .from('settings')
      .select('value')
      .eq('key', 'uscis_access_token')
      .single()

    if (cachedToken?.value) {
      const tokenData: CachedToken = JSON.parse(cachedToken.value)
      const now = Date.now()
      
      // If token is still valid (with 5 minute buffer), use it
      if (tokenData.expires_at > now + (5 * 60 * 1000)) {
        console.log('Using cached USCIS access token')
        return tokenData.access_token
      }
    }

    // Request new token
    console.log('Requesting new USCIS access token')
    const tokenResponse = await fetch(USCIS_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        'grant_type': 'client_credentials',
        'client_id': USCIS_CLIENT_ID,
        'client_secret': USCIS_CLIENT_SECRET,
      }),
    })

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text()
      throw new Error(`Token request failed: ${tokenResponse.status} - ${errorText}`)
    }

    const tokenData: TokenResponse = await tokenResponse.json()
    
    if (!tokenData.access_token) {
      throw new Error('No access token received from USCIS API')
    }

    // Cache the token
    const expiresAt = Date.now() + (tokenData.expires_in * 1000)
    const cacheData: CachedToken = {
      access_token: tokenData.access_token,
      expires_at: expiresAt
    }

    await supabase
      .from('settings')
      .upsert({
        key: 'uscis_access_token',
        value: JSON.stringify(cacheData),
        description: 'Cached USCIS API access token'
      })

    console.log('New USCIS access token obtained and cached')
    return tokenData.access_token

  } catch (error) {
    console.error('Error getting USCIS access token:', error)
    throw new Error(`Failed to obtain USCIS access token: ${error.message}`)
  }
}

// Enhanced case status response interface
interface EnhancedCaseStatusResult {
  caseStatus: string;
  formType?: string;
  dateOfReceipt?: string;
  lastUpdatedDate?: string;
}

// Helper function to format dates consistently
function formatDateForForm(dateString: string | undefined): string | undefined {
  if (!dateString) return undefined;

  try {
    // Handle different date formats that might come from USCIS API
    let date: Date;

    // If it's already in YYYY-MM-DD format, return as is
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
      return dateString;
    }

    // Handle USCIS format: "MM-DD-YYYY HH:mm:ss"
    const uscisDateMatch = dateString.match(/^(\d{2})-(\d{2})-(\d{4})\s+\d{2}:\d{2}:\d{2}$/);
    if (uscisDateMatch) {
      const [, month, day, year] = uscisDateMatch;
      // Convert MM-DD-YYYY to YYYY-MM-DD
      const formattedDate = `${year}-${month}-${day}`;
      console.log(`Converted USCIS date format: ${dateString} -> ${formattedDate}`);
      return formattedDate;
    }

    // Handle USCIS format without time: "MM-DD-YYYY"
    const uscisDateOnlyMatch = dateString.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (uscisDateOnlyMatch) {
      const [, month, day, year] = uscisDateOnlyMatch;
      // Convert MM-DD-YYYY to YYYY-MM-DD
      const formattedDate = `${year}-${month}-${day}`;
      console.log(`Converted USCIS date format: ${dateString} -> ${formattedDate}`);
      return formattedDate;
    }

    // If it's an ISO string with time, extract just the date part
    if (dateString.includes('T')) {
      date = new Date(dateString);
    } else {
      // Try to parse as is
      date = new Date(dateString);
    }

    // Check if date is valid
    if (isNaN(date.getTime())) {
      console.warn('Invalid date format received:', dateString);
      return undefined;
    }

    // Return in YYYY-MM-DD format for HTML date inputs
    return date.toISOString().split('T')[0];
  } catch (error) {
    console.warn('Error formatting date:', dateString, error);
    return undefined;
  }
}

// Retry configuration
interface RetryConfig {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  retryableStatusCodes: number[];
}

const RETRY_CONFIG: RetryConfig = {
  maxRetries: 3,
  baseDelay: 1000, // 1 second
  maxDelay: 10000, // 10 seconds
  retryableStatusCodes: [503, 502, 504, 429] // Service unavailable, bad gateway, gateway timeout, rate limited
}

// Sleep function for retry delays
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// Calculate exponential backoff delay
function calculateRetryDelay(attempt: number, baseDelay: number, maxDelay: number): number {
  const exponentialDelay = baseDelay * Math.pow(2, attempt)
  const jitter = Math.random() * 0.1 * exponentialDelay // Add 10% jitter
  return Math.min(exponentialDelay + jitter, maxDelay)
}

// Enhanced error classification
interface ApiError {
  type: 'TEMPORARY' | 'PERMANENT' | 'AUTHENTICATION' | 'VALIDATION' | 'RATE_LIMIT';
  message: string;
  retryable: boolean;
  statusCode: number;
}

function classifyError(response: Response, errorText: string): ApiError {
  const status = response.status

  // Handle specific status codes
  switch (status) {
    case 503:
      return {
        type: 'TEMPORARY',
        message: 'The USCIS Case Status API is temporarily unavailable. This may be due to maintenance or high traffic. Please try again in a few minutes.',
        retryable: true,
        statusCode: status
      }
    case 502:
    case 504:
      return {
        type: 'TEMPORARY',
        message: 'Gateway error occurred while connecting to USCIS API. Please try again.',
        retryable: true,
        statusCode: status
      }
    case 429:
      return {
        type: 'RATE_LIMIT',
        message: 'Rate limit exceeded. Please wait a moment before trying again.',
        retryable: true,
        statusCode: status
      }
    case 401:
    case 403:
      return {
        type: 'AUTHENTICATION',
        message: 'Authentication failed with USCIS API. Please contact support.',
        retryable: false,
        statusCode: status
      }
    case 400:
      return {
        type: 'VALIDATION',
        message: 'Invalid request format or receipt number not found.',
        retryable: false,
        statusCode: status
      }
    case 404:
      // Distinguish between endpoint not found vs case not found
      if (errorText.includes('case-status') || errorText.includes('endpoint') || errorText.includes('path') || errorText.includes('proxy')) {
        return {
          type: 'PERMANENT',
          message: 'USCIS API endpoint configuration error. The API endpoint URL may have changed. Please contact support.',
          retryable: false,
          statusCode: status
        }
      } else {
        return {
          type: 'VALIDATION',
          message: 'Receipt number not found in USCIS system.',
          retryable: false,
          statusCode: status
        }
      }
    default:
      // Check error text for specific patterns
      if (errorText.includes('Case Status API Sandbox is unavailable')) {
        return {
          type: 'TEMPORARY',
          message: 'The Case Status API Sandbox is unavailable at this time. Please retry your API request during normal operation hours M-F 7:00AM EST - 8:00 PM EST',
          retryable: true,
          statusCode: status
        }
      }

      return {
        type: 'PERMANENT',
        message: `Unexpected error occurred (${status}). Please contact support if this persists.`,
        retryable: false,
        statusCode: status
      }
  }
}

// Get case status from USCIS API with enhanced retry logic and error handling
async function getCaseStatus(receiptNumber: string, accessToken: string): Promise<EnhancedCaseStatusResult> {
  let lastError: ApiError | null = null

  for (let attempt = 0; attempt <= RETRY_CONFIG.maxRetries; attempt++) {
    try {
      console.log(`Fetching case status for receipt number: ${receiptNumber} (attempt ${attempt + 1}/${RETRY_CONFIG.maxRetries + 1})`)

      const response = await fetch(`${USCIS_CASE_STATUS_URL}/${receiptNumber}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json',
          'User-Agent': 'ATEK-ConsultantOps/1.0'
        },
        // Add timeout to prevent hanging requests
        signal: AbortSignal.timeout(15000) // 15 second timeout
      })

      if (!response.ok) {
        let errorText = ''
        try {
          errorText = await response.text()
          console.log(`USCIS API error response (attempt ${attempt + 1}):`, {
            status: response.status,
            statusText: response.statusText,
            body: errorText
          })
        } catch (textError) {
          console.warn('Could not read error response text:', textError)
        }

        const apiError = classifyError(response, errorText)
        lastError = apiError

        // If this is the last attempt or error is not retryable, throw immediately
        if (attempt === RETRY_CONFIG.maxRetries || !apiError.retryable) {
          throw new Error(apiError.message)
        }

        // If retryable, wait before next attempt
        if (RETRY_CONFIG.retryableStatusCodes.includes(response.status)) {
          const delay = calculateRetryDelay(attempt, RETRY_CONFIG.baseDelay, RETRY_CONFIG.maxDelay)
          console.log(`Retrying in ${delay}ms due to ${apiError.type} error...`)
          await sleep(delay)
          continue
        }

        // Non-retryable error
        throw new Error(apiError.message)
      }

      // Success - parse response
      const data: CaseStatusResponse = await response.json()
      console.log('Full USCIS API response:', JSON.stringify(data, null, 2))

      if (data.error) {
        // Extract the clean error message from the USCIS API response
        const errorMessage = data.error.message || 'Unknown API error'
        throw new Error(errorMessage)
      }

      // Handle both possible response formats
      let caseStatus: string | undefined
      let formType: string | undefined
      let dateOfReceipt: string | undefined
      let lastUpdatedDate: string | undefined

      // Check for new format first (CaseStatusResponse wrapper)
      if (data.CaseStatusResponse) {
        console.log('Using CaseStatusResponse format')
        caseStatus = data.CaseStatusResponse.caseStatus
        formType = data.CaseStatusResponse.formType
        dateOfReceipt = data.CaseStatusResponse.dateOfReceipt
        lastUpdatedDate = data.CaseStatusResponse.lastUpdatedDate
        console.log('Extracted dates:', { dateOfReceipt, lastUpdatedDate })
      }
      // Handle actual USCIS API format (case_status wrapper)
      else if (data.case_status) {
        console.log('Using case_status format')
        caseStatus = data.case_status.current_case_status_text_en

        // Use the actual field names from USCIS API response
        formType = data.case_status.formType || data.case_status.form_type

        // Map the actual USCIS date fields
        dateOfReceipt = data.case_status.submittedDate || data.case_status.date_of_receipt
        lastUpdatedDate = data.case_status.modifiedDate || data.case_status.last_updated_date

        // If submittedDate and modifiedDate are empty strings or null, extract from hist_case_status
        if ((!dateOfReceipt || dateOfReceipt === '') && (!lastUpdatedDate || lastUpdatedDate === '')) {
          if (data.case_status.hist_case_status && Array.isArray(data.case_status.hist_case_status)) {
            const historyDates = data.case_status.hist_case_status
              .map(item => item.date)
              .filter(date => date && date !== '')
              .sort(); // Sort dates in ascending order

            if (historyDates.length > 0) {
              dateOfReceipt = historyDates[0]; // Earliest date as Date of Filing
              lastUpdatedDate = historyDates[historyDates.length - 1]; // Most recent date as Status Last Updated
              console.log('Extracted dates from hist_case_status:', {
                dateOfReceipt,
                lastUpdatedDate,
                totalHistoryEntries: historyDates.length
              });
            }
          }
        }

        console.log('Final USCIS dates:', {
          submittedDate: data.case_status.submittedDate,
          modifiedDate: data.case_status.modifiedDate,
          dateOfReceipt,
          lastUpdatedDate
        })
      }

      if (!caseStatus) {
        throw new Error('No case status found in API response')
      }

      // Extract enhanced data from the response with proper date formatting
      const result: EnhancedCaseStatusResult = {
        caseStatus,
        formType,
        dateOfReceipt: formatDateForForm(dateOfReceipt),
        lastUpdatedDate: formatDateForForm(lastUpdatedDate)
      }

      console.log(`Enhanced case status retrieved successfully:`, result)
      return result

    } catch (error) {
      console.error(`Error fetching case status (attempt ${attempt + 1}):`, error)

      // If this is a timeout or network error, and we have retries left, continue
      if (attempt < RETRY_CONFIG.maxRetries &&
          (error.name === 'TimeoutError' || error.name === 'AbortError' || error.message.includes('fetch'))) {
        const delay = calculateRetryDelay(attempt, RETRY_CONFIG.baseDelay, RETRY_CONFIG.maxDelay)
        console.log(`Network error, retrying in ${delay}ms...`)
        await sleep(delay)
        continue
      }

      // Re-throw the error if no more retries or non-retryable error
      throw error
    }
  }

  // This should never be reached, but just in case
  throw new Error(lastError?.message || 'Failed to fetch case status after all retry attempts')
}

// Health check function to test USCIS API availability
async function healthCheck(supabase: any): Promise<{
  status: 'healthy' | 'degraded' | 'unhealthy';
  message: string;
  timestamp: string;
  details?: any;
}> {
  try {
    // Test token acquisition
    const accessToken = await getValidAccessToken(supabase)

    // Test API endpoint with a known test case (this will likely fail but gives us endpoint info)
    const testResponse = await fetch(`${USCIS_CASE_STATUS_URL}/TEST123456789`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Accept': 'application/json',
        'User-Agent': 'ATEK-ConsultantOps/1.0'
      },
      signal: AbortSignal.timeout(10000) // 10 second timeout for health check
    })

    const responseText = await testResponse.text()

    if (testResponse.status === 404) {
      // Check if it's an endpoint error vs case not found error
      if (responseText.includes('case-status') || responseText.includes('proxy') || responseText.includes('endpoint')) {
        return {
          status: 'unhealthy',
          message: 'USCIS API endpoint configuration error detected',
          timestamp: new Date().toISOString(),
          details: {
            statusCode: testResponse.status,
            response: responseText,
            endpoint: USCIS_CASE_STATUS_URL
          }
        }
      } else {
        // 404 for test case is expected - API is working
        return {
          status: 'healthy',
          message: 'USCIS API is responding normally (test case returned expected 404)',
          timestamp: new Date().toISOString(),
          details: {
            statusCode: testResponse.status,
            endpoint: USCIS_CASE_STATUS_URL
          }
        }
      }
    } else if (testResponse.status === 503) {
      return {
        status: 'degraded',
        message: 'USCIS API is temporarily unavailable (503)',
        timestamp: new Date().toISOString(),
        details: {
          statusCode: testResponse.status,
          response: responseText
        }
      }
    } else {
      return {
        status: 'healthy',
        message: `USCIS API responded with status ${testResponse.status}`,
        timestamp: new Date().toISOString(),
        details: {
          statusCode: testResponse.status,
          endpoint: USCIS_CASE_STATUS_URL
        }
      }
    }
  } catch (error) {
    return {
      status: 'unhealthy',
      message: `Health check failed: ${error.message}`,
      timestamp: new Date().toISOString(),
      details: {
        error: error.message,
        endpoint: USCIS_CASE_STATUS_URL
      }
    }
  }
}

serve(async (req: Request) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Initialize Supabase client
    const supabaseUrl = (globalThis as any).Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = (globalThis as any).Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Handle health check requests
    if (req.method === 'GET' && new URL(req.url).pathname.endsWith('/health')) {
      const healthStatus = await healthCheck(supabase)
      return new Response(
        JSON.stringify(healthStatus),
        {
          status: healthStatus.status === 'healthy' ? 200 : healthStatus.status === 'degraded' ? 503 : 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Only allow POST requests for case status
    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({ error: 'Method not allowed. Use POST for case status or GET /health for health check.' }),
        {
          status: 405,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Parse request body
    const { receiptNumber } = await req.json()

    if (!receiptNumber) {
      return new Response(
        JSON.stringify({ error: 'Receipt number is required' }),
        { 
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Validate receipt number format (13 characters, alphanumeric)
    if (!/^[A-Z]{3}\d{10}$/.test(receiptNumber)) {
      return new Response(
        JSON.stringify({ error: 'Invalid receipt number format. Expected format: ABC1234567890' }),
        { 
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Get access token and fetch case status
    const accessToken = await getValidAccessToken(supabase)
    const caseStatusResult = await getCaseStatus(receiptNumber, accessToken)

    const response = {
      success: true,
      receiptNumber,
      caseStatus: caseStatusResult.caseStatus,
      formType: caseStatusResult.formType,
      dateOfReceipt: caseStatusResult.dateOfReceipt,
      lastUpdatedDate: caseStatusResult.lastUpdatedDate,
      timestamp: new Date().toISOString()
    }

    return new Response(
      JSON.stringify(response),
      { 
        headers: { 
          ...corsHeaders, 
          'Content-Type': 'application/json' 
        } 
      }
    )

  } catch (error) {
    console.error('Error in USCIS case status function:', error)

    // Handle specific error types and extract clean error messages
    let errorMessage = error.message || 'Unknown error occurred'
    let statusCode = 500

    // Parse different types of errors to extract meaningful messages
    if (error.message.includes('Case Status API Sandbox is unavailable')) {
      statusCode = 503
      errorMessage = 'The Case Status API Sandbox is unavailable at this time. Please retry your API request during normal operation hours M-F 7:00AM EST - 8:00 PM EST'
    } else if (error.message.includes('Token request failed') || error.message.includes('access token')) {
      statusCode = 401
      errorMessage = 'Authentication failed with USCIS API'
    } else if (error.message.includes('Case status request failed')) {
      statusCode = 400
      // Try to extract the actual USCIS API error from the response
      try {
        // Look for JSON error response in the error message
        const errorMatch = error.message.match(/(\{.*\})/)
        if (errorMatch) {
          const errorData = JSON.parse(errorMatch[1])
          if (errorData.error && errorData.error.message) {
            errorMessage = errorData.error.message
          } else if (errorData.message) {
            errorMessage = errorData.message
          }
        } else {
          // Check for specific USCIS API error patterns
          if (error.message.includes('503') && error.message.includes('unavailable')) {
            errorMessage = 'The Case Status API Sandbox is unavailable at this time. Please retry your API request during normal operation hours M-F 7:00AM EST - 8:00 PM EST'
            statusCode = 503
          } else {
            errorMessage = 'Failed to retrieve case status from USCIS API'
          }
        }
      } catch (parseError) {
        console.warn('Could not parse USCIS API error response:', parseError)
        errorMessage = 'Failed to retrieve case status from USCIS API'
      }
    } else if (error.message.includes('No case status found')) {
      statusCode = 404
      errorMessage = 'No case status found for the provided receipt number'
    } else if (error.message.includes('Invalid receipt number')) {
      statusCode = 400
      errorMessage = 'Invalid receipt number format or receipt number not found'
    }

    return new Response(
      JSON.stringify({
        success: false,
        error: errorMessage,
        timestamp: new Date().toISOString()
      }),
      {
        status: statusCode,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json'
        }
      }
    )
  }
})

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
const USCIS_CASE_STATUS_URL = 'https://api-int.uscis.gov/case-status'

// Rate limiting configuration
const RATE_LIMIT_CONFIG = {
  maxConcurrentRequests: 5,
  delayBetweenRequests: 1000, // 1 second delay between requests
  maxRetries: 3,
  retryDelay: 2000 // 2 seconds delay between retries
}

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

interface CachedToken {
  access_token: string;
  expires_at: number;
}

interface CaseStatusResult {
  caseStatus: string;
  formType?: string;
  dateOfReceipt?: string;
  lastUpdatedDate?: string;
}

interface CaseRecord {
  id: string;
  receipt_number: string;
  case_status?: string;
  status_last_updated?: string;
  case_type: 'h1b' | 'green_card_i140' | 'green_card_i485';
  // For Green Card cases
  i140_case_status?: string;
  i140_last_modified_date?: string;
  i485_case_status?: string;
  i485_last_modified_date?: string;
}

interface UpdateResult {
  caseId: string;
  receiptNumber: string;
  caseType: string;
  result: 'updated' | 'no_change' | 'api_error' | 'validation_error' | 'not_found';
  previousStatus?: string;
  newStatus?: string;
  previousLastUpdated?: string;
  newLastUpdated?: string;
  errorMessage?: string;
  apiResponseTime?: number;
  apiResponseData?: any;
}

interface AutomationRunStats {
  totalCasesProcessed: number;
  h1bCasesProcessed: number;
  greenCardCasesProcessed: number;
  successfulUpdates: number;
  failedUpdates: number;
  apiCallsMade: number;
  errorsEncountered: number;
}

// Get valid access token (reuse existing logic from uscis-case-status function)
async function getValidAccessToken(supabase: any): Promise<string> {
  try {
    // Check for cached token first
    const { data: cachedTokenData, error: cacheError } = await supabase
      .from('settings')
      .select('value')
      .eq('key', 'uscis_access_token')
      .single()

    if (!cacheError && cachedTokenData?.value) {
      try {
        const cachedToken: CachedToken = JSON.parse(cachedTokenData.value)
        
        // Check if token is still valid (with 5 minute buffer)
        if (cachedToken.expires_at > Date.now() + (5 * 60 * 1000)) {
          console.log('Using cached USCIS access token')
          return cachedToken.access_token
        }
      } catch (parseError) {
        console.warn('Could not parse cached token, requesting new one')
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

// Get case status from USCIS API with rate limiting
async function getCaseStatusWithRateLimit(
  receiptNumber: string, 
  accessToken: string
): Promise<{ result: CaseStatusResult | null; responseTime: number; error?: string }> {
  const startTime = Date.now()
  
  for (let attempt = 0; attempt <= RATE_LIMIT_CONFIG.maxRetries; attempt++) {
    try {
      console.log(`Fetching case status for ${receiptNumber} (attempt ${attempt + 1}/${RATE_LIMIT_CONFIG.maxRetries + 1})`)

      const response = await fetch(`${USCIS_CASE_STATUS_URL}/${receiptNumber}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Accept': 'application/json',
          'User-Agent': 'ATEK-ConsultantOps-Automation/1.0'
        },
        signal: AbortSignal.timeout(15000) // 15 second timeout
      })

      const responseTime = Date.now() - startTime

      if (response.ok) {
        const data = await response.json()
        return {
          result: {
            caseStatus: data.caseStatus || data.status,
            formType: data.formType,
            dateOfReceipt: data.dateOfReceipt,
            lastUpdatedDate: data.lastUpdatedDate
          },
          responseTime
        }
      } else {
        const errorText = await response.text()
        
        // Handle specific error cases
        if (response.status === 404) {
          return {
            result: null,
            responseTime,
            error: 'Receipt number not found in USCIS system'
          }
        } else if (response.status === 503) {
          // Service unavailable - retry after delay
          if (attempt < RATE_LIMIT_CONFIG.maxRetries) {
            console.log(`Service unavailable, retrying in ${RATE_LIMIT_CONFIG.retryDelay}ms...`)
            await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_CONFIG.retryDelay))
            continue
          }
        }
        
        return {
          result: null,
          responseTime,
          error: `API error: ${response.status} - ${errorText}`
        }
      }
    } catch (error) {
      const responseTime = Date.now() - startTime
      
      if (attempt < RATE_LIMIT_CONFIG.maxRetries) {
        console.log(`Request failed, retrying in ${RATE_LIMIT_CONFIG.retryDelay}ms...`, error)
        await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_CONFIG.retryDelay))
        continue
      }
      
      return {
        result: null,
        responseTime,
        error: `Request failed: ${error.message}`
      }
    }
  }

  return {
    result: null,
    responseTime: Date.now() - startTime,
    error: 'Max retries exceeded'
  }
}

// Add delay between requests to respect rate limits
async function rateLimitDelay(): Promise<void> {
  await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_CONFIG.delayBetweenRequests))
}

// Process a single case and update database if needed
async function processSingleCase(
  caseRecord: CaseRecord,
  accessToken: string,
  supabase: any,
  automationRunId: string
): Promise<UpdateResult> {
  const { id, receipt_number, case_status, status_last_updated, case_type } = caseRecord

  try {
    // Validate receipt number format
    if (!/^[A-Z]{3}\d{10}$/.test(receipt_number)) {
      const result: UpdateResult = {
        caseId: id,
        receiptNumber: receipt_number,
        caseType: case_type,
        result: 'validation_error',
        errorMessage: 'Invalid receipt number format'
      }
      await logCaseUpdate(supabase, automationRunId, result)
      return result
    }

    // Fetch case status from USCIS API
    const { result: apiResult, responseTime, error } = await getCaseStatusWithRateLimit(
      receipt_number,
      accessToken
    )

    if (error || !apiResult) {
      const result: UpdateResult = {
        caseId: id,
        receiptNumber: receipt_number,
        caseType: case_type,
        result: error?.includes('not found') ? 'not_found' : 'api_error',
        errorMessage: error,
        apiResponseTime: responseTime
      }
      await logCaseUpdate(supabase, automationRunId, result)
      return result
    }

    // Check if update is needed
    const newStatus = apiResult.caseStatus
    const newLastUpdated = apiResult.lastUpdatedDate

    // Convert dates for comparison
    const currentLastUpdated = status_last_updated ? new Date(status_last_updated).toISOString().split('T')[0] : null
    const apiLastUpdated = newLastUpdated ? new Date(newLastUpdated).toISOString().split('T')[0] : null

    const statusChanged = case_status !== newStatus
    const dateChanged = currentLastUpdated !== apiLastUpdated

    if (!statusChanged && !dateChanged) {
      const result: UpdateResult = {
        caseId: id,
        receiptNumber: receipt_number,
        caseType: case_type,
        result: 'no_change',
        previousStatus: case_status,
        newStatus: newStatus,
        previousLastUpdated: currentLastUpdated,
        newLastUpdated: apiLastUpdated,
        apiResponseTime: responseTime,
        apiResponseData: apiResult
      }
      await logCaseUpdate(supabase, automationRunId, result)
      return result
    }

    // Update database based on case type
    let updateError: any = null
    if (case_type === 'h1b') {
      const { error } = await supabase
        .from('h1b_tracking')
        .update({
          case_status: newStatus,
          status_last_updated: apiLastUpdated,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
      updateError = error
    } else if (case_type === 'green_card_i140') {
      const { error } = await supabase
        .from('green_card_tracking')
        .update({
          i140_case_status: newStatus,
          i140_last_modified_date: apiLastUpdated,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
      updateError = error
    } else if (case_type === 'green_card_i485') {
      const { error } = await supabase
        .from('green_card_tracking')
        .update({
          i485_case_status: newStatus,
          i485_last_modified_date: apiLastUpdated,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
      updateError = error
    }

    if (updateError) {
      const result: UpdateResult = {
        caseId: id,
        receiptNumber: receipt_number,
        caseType: case_type,
        result: 'api_error',
        errorMessage: `Database update failed: ${updateError.message}`,
        apiResponseTime: responseTime
      }
      await logCaseUpdate(supabase, automationRunId, result)
      return result
    }

    // Successful update
    const result: UpdateResult = {
      caseId: id,
      receiptNumber: receipt_number,
      caseType: case_type,
      result: 'updated',
      previousStatus: case_status,
      newStatus: newStatus,
      previousLastUpdated: currentLastUpdated,
      newLastUpdated: apiLastUpdated,
      apiResponseTime: responseTime,
      apiResponseData: apiResult
    }
    await logCaseUpdate(supabase, automationRunId, result)
    return result

  } catch (error) {
    const result: UpdateResult = {
      caseId: id,
      receiptNumber: receipt_number,
      caseType: case_type,
      result: 'api_error',
      errorMessage: `Unexpected error: ${error.message}`
    }
    await logCaseUpdate(supabase, automationRunId, result)
    return result
  }
}

// Log individual case update result
async function logCaseUpdate(
  supabase: any,
  automationRunId: string,
  result: UpdateResult
): Promise<void> {
  try {
    await supabase
      .from('uscis_case_update_logs')
      .insert({
        automation_run_id: automationRunId,
        case_type: result.caseType,
        case_id: result.caseId,
        receipt_number: result.receiptNumber,
        previous_status: result.previousStatus,
        new_status: result.newStatus,
        previous_last_updated: result.previousLastUpdated,
        new_last_updated: result.newLastUpdated,
        update_result: result.result,
        api_response_time_ms: result.apiResponseTime,
        error_message: result.errorMessage,
        api_response_data: result.apiResponseData
      })
  } catch (error) {
    console.error('Failed to log case update:', error)
    // Don't throw here to avoid breaking the main process
  }
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    console.log('Starting automated USCIS case status update process')
    
    // Initialize Supabase client with correct credentials
    const supabaseUrl = 'https://yppyiisuvytbblusvtoh.supabase.co'
    const supabaseServiceKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlwcHlpaXN1dnl0YmJsdXN2dG9oIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1MDk1NjM2MCwiZXhwIjoyMDY2NTMyMzYwfQ.Dc1s74YpTwF-HwbQKZ1lW6OgAfmmwtt4oqVjHNf-JDM'
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Create automation run record
    const runStartTime = new Date()
    const { data: automationRun, error: runError } = await supabase
      .from('uscis_automation_runs')
      .insert({
        start_time: runStartTime.toISOString(),
        status: 'running'
      })
      .select()
      .single()

    if (runError) {
      throw new Error(`Failed to create automation run record: ${runError.message}`)
    }

    const automationRunId = automationRun.id
    console.log(`Created automation run: ${automationRunId}`)

    // Initialize stats
    const stats: AutomationRunStats = {
      totalCasesProcessed: 0,
      h1bCasesProcessed: 0,
      greenCardCasesProcessed: 0,
      successfulUpdates: 0,
      failedUpdates: 0,
      apiCallsMade: 0,
      errorsEncountered: 0
    }

    const updateResults: UpdateResult[] = []
    const errors: string[] = []

    try {
      // Get access token
      const accessToken = await getValidAccessToken(supabase)
      console.log('Successfully obtained USCIS access token')

      // Fetch all H1B cases with receipt numbers
      console.log('Fetching H1B cases with receipt numbers...')
      const { data: h1bCases, error: h1bError } = await supabase
        .from('h1b_tracking')
        .select('id, receipt_number, case_status, status_last_updated')
        .not('receipt_number', 'is', null)
        .neq('receipt_number', '')

      if (h1bError) {
        throw new Error(`Failed to fetch H1B cases: ${h1bError.message}`)
      }

      // Fetch all Green Card I-140 cases with receipt numbers
      console.log('Fetching Green Card I-140 cases with receipt numbers...')
      const { data: i140Cases, error: i140Error } = await supabase
        .from('green_card_tracking')
        .select('id, i140_case_number, i140_case_status, i140_last_modified_date')
        .not('i140_case_number', 'is', null)
        .neq('i140_case_number', '')

      if (i140Error) {
        throw new Error(`Failed to fetch Green Card I-140 cases: ${i140Error.message}`)
      }

      // Fetch all Green Card I-485 cases with receipt numbers
      console.log('Fetching Green Card I-485 cases with receipt numbers...')
      const { data: i485Cases, error: i485Error } = await supabase
        .from('green_card_tracking')
        .select('id, i485_case_number, i485_case_status, i485_last_modified_date')
        .not('i485_case_number', 'is', null)
        .neq('i485_case_number', '')

      if (i485Error) {
        throw new Error(`Failed to fetch Green Card I-485 cases: ${i485Error.message}`)
      }

      // Prepare case records for processing
      const allCases: CaseRecord[] = [
        ...(h1bCases || []).map(c => ({
          id: c.id,
          receipt_number: c.receipt_number,
          case_status: c.case_status,
          status_last_updated: c.status_last_updated,
          case_type: 'h1b' as const
        })),
        ...(i140Cases || []).map(c => ({
          id: c.id,
          receipt_number: c.i140_case_number,
          case_status: c.i140_case_status,
          status_last_updated: c.i140_last_modified_date,
          case_type: 'green_card_i140' as const
        })),
        ...(i485Cases || []).map(c => ({
          id: c.id,
          receipt_number: c.i485_case_number,
          case_status: c.i485_case_status,
          status_last_updated: c.i485_last_modified_date,
          case_type: 'green_card_i485' as const
        }))
      ]

      console.log(`Found ${allCases.length} cases to process (${h1bCases?.length || 0} H1B, ${i140Cases?.length || 0} I-140, ${i485Cases?.length || 0} I-485)`)
      stats.totalCasesProcessed = allCases.length
      stats.h1bCasesProcessed = h1bCases?.length || 0
      stats.greenCardCasesProcessed = (i140Cases?.length || 0) + (i485Cases?.length || 0)

      // Process cases in batches to respect rate limits
      const batchSize = RATE_LIMIT_CONFIG.maxConcurrentRequests
      for (let i = 0; i < allCases.length; i += batchSize) {
        const batch = allCases.slice(i, i + batchSize)
        console.log(`Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(allCases.length / batchSize)} (${batch.length} cases)`)

        // Process batch concurrently but with rate limiting
        const batchPromises = batch.map(async (caseRecord, index) => {
          // Add staggered delay to avoid hitting rate limits
          if (index > 0) {
            await new Promise(resolve => setTimeout(resolve, index * 200)) // 200ms stagger
          }

          return await processSingleCase(caseRecord, accessToken, supabase, automationRunId)
        })

        const batchResults = await Promise.all(batchPromises)
        updateResults.push(...batchResults)

        // Update stats
        for (const result of batchResults) {
          stats.apiCallsMade++
          if (result.result === 'updated') {
            stats.successfulUpdates++
          } else if (result.result === 'api_error' || result.result === 'validation_error') {
            stats.failedUpdates++
            if (result.errorMessage) {
              errors.push(`${result.receiptNumber}: ${result.errorMessage}`)
            }
          }
        }

        // Add delay between batches
        if (i + batchSize < allCases.length) {
          console.log(`Waiting ${RATE_LIMIT_CONFIG.delayBetweenRequests}ms before next batch...`)
          await rateLimitDelay()
        }
      }

      // Calculate execution duration
      const runEndTime = new Date()
      const executionDurationSeconds = Math.round((runEndTime.getTime() - runStartTime.getTime()) / 1000)

      // Determine final status
      const finalStatus = stats.errorsEncountered > 0
        ? (stats.successfulUpdates > 0 ? 'partial' : 'failed')
        : 'completed'

      // Create summary log
      const summaryLog = `Automation completed: ${stats.successfulUpdates} successful updates, ${stats.failedUpdates} failed updates, ${stats.apiCallsMade} API calls made. Duration: ${executionDurationSeconds}s`

      // Update automation run with final results
      await supabase
        .from('uscis_automation_runs')
        .update({
          status: finalStatus,
          end_time: runEndTime.toISOString(),
          total_cases_processed: stats.totalCasesProcessed,
          h1b_cases_processed: stats.h1bCasesProcessed,
          green_card_cases_processed: stats.greenCardCasesProcessed,
          successful_updates: stats.successfulUpdates,
          failed_updates: stats.failedUpdates,
          api_calls_made: stats.apiCallsMade,
          errors_encountered: errors.length,
          execution_duration_seconds: executionDurationSeconds,
          summary_log: summaryLog,
          error_details: errors.length > 0 ? { errors } : null
        })
        .eq('id', automationRunId)

      console.log(summaryLog)

      return new Response(
        JSON.stringify({
          success: true,
          automationRunId,
          stats,
          summary: summaryLog,
          errors: errors.length > 0 ? errors : undefined
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )

    } catch (error) {
      console.error('Error in automation process:', error)
      errors.push(error.message)
      stats.errorsEncountered++

      // Update automation run with failure status
      await supabase
        .from('uscis_automation_runs')
        .update({
          status: 'failed',
          end_time: new Date().toISOString(),
          errors_encountered: stats.errorsEncountered,
          error_details: { errors },
          summary_log: `Automation failed: ${error.message}`
        })
        .eq('id', automationRunId)

      return new Response(
        JSON.stringify({
          success: false,
          error: error.message,
          automationRunId
        }),
        { 
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
        }
      )
    }

  } catch (error) {
    console.error('Critical error in USCIS automation:', error)
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Critical error in automation process',
        details: error.message
      }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      }
    )
  }
})

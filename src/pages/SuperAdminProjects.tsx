import React, { useState, useEffect } from 'react';
import { Plus, Building, CheckCircle, XCircle, RefreshCw, Search, Eye, Trash2 } from 'lucide-react';
import { projectService } from '../services/projectService';
import { supabase } from '../lib/supabase';
import { userService } from '../services/userService';
import { subscriptionService } from '../services/subscriptionService';
import { userLimitService } from '../services/userLimitService';
import { getPlanTierPriceAndCurrency, useCurrency } from '../context/CurrencyContext';
import { toastService } from '../services/toastService';

import { useProject } from '../context/ProjectContext';
import { useAuth } from '../context/AuthContext';
import { PDFStorageService } from '../services/pdfStorageService';
import AuthInviteService from '../services/authInviteService';
import ProjectSettings from '../components/ProjectSettings';
import CreateProjectModal from '../components/CreateProjectModal';
import ProjectDetailsModal from '../components/ProjectDetailsModal';
import DeleteProjectModal from '../components/DeleteProjectModal';
import type { Project, UserWithoutPassword, ProjectLimitsSummary } from '../types/database';

export default function SuperAdminProjects() {
  const { refreshProjects } = useProject();
  const { currentUser } = useAuth();
  const { formatCurrency } = useCurrency();
  const [projects, setProjects] = useState<(Project & {
    suspended_at?: string | null;
    plan_tier_id?: string | null;
    suspension_reason?: string | null;
    suspended_by?: string | null;
  })[]>([]);
  const [filteredProjects, setFilteredProjects] = useState<(Project & {
    suspended_at?: string | null;
    plan_tier_id?: string | null;
    suspension_reason?: string | null;
    suspended_by?: string | null;
  })[]>([]);
  const [users, setUsers] = useState<UserWithoutPassword[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [, setError] = useState<string | null>(null);
  const [showCreateProject, setShowCreateProject] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [showProjectSettings, setShowProjectSettings] = useState(false);
  const [showProjectDetails, setShowProjectDetails] = useState(false);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [isDeletingProject, setIsDeletingProject] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [autoRefreshEnabled] = useState(false);
  const [, setProjectStats] = useState<Record<string, any>>({});
  const [projectLimits, setProjectLimits] = useState<ProjectLimitsSummary[]>([]);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [showAdminConfirmPassword, setShowAdminConfirmPassword] = useState(false);
  const [availableTiers, setAvailableTiers] = useState<any[]>([]);
  const [projectSubscriptions, setProjectSubscriptions] = useState<Map<string, any>>(new Map());

  // Search and filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'suspended'>('all');

  // Form state for creating/editing projects
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    invoice_prefix: '',
    company_address: '',
    company_email: '',
    company_phone: '',
    logo_url: '',
    plan_tier_id: '',
    admin_email: '',
    admin_full_name: ''
  });

  const loadData = async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      console.log('🔄 Starting data load...');

      // Direct database query to load projects
      // Note: Authentication is already validated by SuperAdminRoute wrapper
      console.log('🔍 Attempting direct projects query...');
      const { data: directProjectsData, error: projectsError } = await supabase
        .from('projects')
        .select('*')
        .order('created_at', { ascending: false });

      console.log('📊 Direct projects query result:');
      console.log('  - Data:', directProjectsData);
      console.log('  - Error:', projectsError);
      console.log('  - Data length:', directProjectsData?.length || 0);

      // Debug plan_tier_id for each project
      if (directProjectsData && directProjectsData.length > 0) {
        console.log('🔍 Checking plan_tier_id for each project:');
        directProjectsData.forEach((proj: any) => {
          console.log(`  - ${proj.name}: plan_tier_id = ${proj.plan_tier_id || 'NULL'}`);
        });
      }

      if (projectsError) {
        console.error('❌ Direct projects query error:', projectsError);
        throw projectsError;
      }

      const projectsData = directProjectsData || [];
      console.log('📊 Final projects data to set:', projectsData);

      // Cast the data to include additional fields from database
      const projectsWithExtendedFields = projectsData as (Project & {
        suspended_at?: string | null;
        plan_tier_id?: string | null;
        suspension_reason?: string | null;
        suspended_by?: string | null;
      })[];

      // Also try the service method for comparison
      try {
        console.log('🔍 Attempting service projects query...');
        const serviceProjectsData = await projectService.getAll();
        console.log('📊 Service projects loaded:', serviceProjectsData);
      } catch (serviceError) {
        console.error('❌ Service projects error:', serviceError);
      }

      // Load other data in parallel with direct queries
      const [usersData, tiersResult, subscriptionsResult] = await Promise.all([
        userService.getAll(),
        supabase.from('plan_tiers').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
        supabase.from('subscriptions').select(`
          id,
          project_id,
          plan_tier_id,
          status,
          end_date,
          plan_tiers (
            id,
            name,
            price_usd,
            price_inr,
            currency,
            billing_period
          )
        `).in('status', ['active', 'trial', 'expiring'])
      ]);

      // Calculate stats from projects data
      const statsData = {
        total: projectsWithExtendedFields.length,
        active: projectsWithExtendedFields.filter(p => p.is_active && !p.suspended_at).length,
        suspended: projectsWithExtendedFields.filter(p => !p.is_active || p.suspended_at).length
      };

      const tiersData = tiersResult.data || [];
      console.log('📊 Direct tiers loaded:', tiersData);

      // Process subscriptions data
      const subscriptionsData = subscriptionsResult.data || [];
      console.log('📊 Subscriptions loaded:', subscriptionsData.length);

      // Create a map of project_id -> subscription with tier info
      const subsMap = new Map();
      subscriptionsData.forEach((sub: any) => {
        if (sub.project_id && sub.plan_tiers) {
          subsMap.set(sub.project_id, {
            ...sub,
            tier: sub.plan_tiers
          });
        }
      });
      console.log('📊 Subscription map created with', subsMap.size, 'entries');

      // Fetch limits for all projects using the updated userLimitService
      console.log('🔍 Fetching limits for all projects using userLimitService...');
      const limitsDataArray = await userLimitService.getAllProjectLimitsSummaries();
      console.log('📊 Project limits loaded from userLimitService:', limitsDataArray);

      // Log specific limits for debugging
      limitsDataArray.forEach(limit => {
        console.log(`📋 Project "${limit.project_name}": ${limit.current_consultants}/${limit.max_consultants} consultants, ${limit.current_employees}/${limit.max_employees} employees`);
      });

      console.log('🔍 SuperAdminProjects - Loaded data:', {
        projects: projectsData?.length || 0,
        users: usersData?.length || 0,
        stats: statsData,
        limits: limitsDataArray.length,
        tiers: tiersData?.length || 0
      });

      console.log('🔍 SuperAdminProjects - Setting projects state:', projectsData);
      console.log('🔄 Setting projects state with data:', projectsWithExtendedFields);
      setProjects(projectsWithExtendedFields);
      console.log('✅ Projects state set - length:', projectsWithExtendedFields.length);

      console.log('🔄 Setting other data states...');
      setUsers(usersData);
      setProjectStats(statsData);
      setProjectLimits(limitsDataArray);
      setAvailableTiers(tiersData);
      setProjectSubscriptions(subsMap);
      setLastUpdated(new Date());
      console.log('✅ All states set successfully');
    } catch (error) {
      console.error('❌ Error loading projects data:', error);
      console.error('❌ Error details:', {
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        error: error
      });

      // Try a simple test query to check basic connectivity
      try {
        console.log('🧪 Testing basic Supabase connectivity...');
        const { data: testData, error: testError } = await supabase
          .from('projects')
          .select('count')
          .limit(1);
        console.log('🧪 Basic connectivity test:', { testData, testError });
      } catch (testErr) {
        console.error('🧪 Basic connectivity failed:', testErr);
      }

      setError(error instanceof Error ? error.message : 'Failed to load data');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
      console.log('🏁 Data loading finished - loading:', false, 'refreshing:', false);
    }
  };

  const handleManualRefresh = async () => {
    console.log('🔄 Manual refresh triggered...');
    await loadData(true);
    await refreshProjects();
  };

  const handleSyncSubscriptionLimits = async () => {
    const confirm = window.confirm(
      '🔄 SYNC SUBSCRIPTION LIMITS\n\n' +
      'This will update all active subscription caps to match their plan tier limits.\n' +
      'This fixes any inconsistencies where subscription caps don\'t match plan tier limits.\n\n' +
      'Are you sure you want to proceed?'
    );

    if (!confirm) return;

    try {
      setIsRefreshing(true);
      console.log('🔄 Syncing subscription limits with plan tier limits...');

      const result = await subscriptionService.syncAllSubscriptionsWithPlanTierLimits();

      alert(
        `✅ SYNC COMPLETED\n\n` +
        `Updated ${result.updated} subscriptions with plan tier limits.\n` +
        `${result.errors.length > 0 ? `Errors: ${result.errors.length}` : 'No errors encountered.'}\n\n` +
        `The Projects page will now show the correct limits from plan tiers.`
      );

      // Refresh data to show updated limits
      await loadData(true);
    } catch (error) {
      console.error('Error syncing subscription limits:', error);
      alert('❌ Failed to sync subscription limits. Please try again.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const formatLastUpdated = (date: Date) => {
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZoneName: 'short'
    });
  };

  useEffect(() => {
    console.log('🚀 SuperAdminProjects mounted, loading data...');
    loadData();

    // Safety timeout to prevent infinite loading
    const timeout = setTimeout(() => {
      if (isLoading) {
        console.log('⚠️ Loading timeout reached, forcing loading to false');
        setIsLoading(false);
      }
    }, 10000);

    return () => clearTimeout(timeout);
  }, []);

  // Filter and search effect
  useEffect(() => {
    let result = [...projects];

    // Apply status filter
    if (filterStatus === 'active') {
      result = result.filter(p => p.is_active && !p.suspended_at);
    } else if (filterStatus === 'suspended') {
      result = result.filter(p => !p.is_active || p.suspended_at);
    }

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(p =>
        p.name?.toLowerCase().includes(query) ||
        p.invoice_prefix?.toLowerCase().includes(query)
      );
    }

    setFilteredProjects(result);
  }, [projects, searchQuery, filterStatus]);

  // Optional auto-refresh with user control (disabled by default)
  useEffect(() => {
    if (!autoRefreshEnabled) return;

    const refreshInterval = setInterval(() => {
      console.log('🔄 Auto-refresh enabled - refreshing dashboard data...');
      handleManualRefresh();
    }, 10 * 60 * 1000); // 10 minutes

    return () => clearInterval(refreshInterval);
  }, [autoRefreshEnabled]);

  const handleSuspendProject = async (project: Project) => {
    const reason = prompt(
      `⚠️ SUSPEND PROJECT: "${project.name}"\n\n` +
      `This will immediately block login access for:\n` +
      `• Project admins\n• HR staff\n• Accountants\n• Immigration managers\n\n` +
      `Enter reason for suspension:`,
      'Administrative action'
    );

    if (reason === null || reason.trim() === '') return; // User cancelled or empty reason

    try {
      await projectService.suspend(project.id, reason.trim(), currentUser?.id);

      alert(
        `✅ Project "${project.name}" has been SUSPENDED.\n\n` +
        `All users in this project can no longer log in.\n` +
        `Reason: ${reason.trim()}`
      );

      await loadData(true);
    } catch (error) {
      console.error('Error suspending project:', error);
      alert('❌ Failed to suspend project. Please try again.');
    }
  };

  const handleActivateProject = async (project: Project) => {
    const suspensionInfo = project.suspended_at
      ? `\n\nSuspension Reason: ${project.suspension_reason || 'No reason provided'}\nSuspended on: ${new Date(project.suspended_at).toLocaleString()}`
      : '';

    const confirm = window.confirm(
      `✅ REACTIVATE PROJECT: "${project.name}"\n\n` +
      `This will restore login access for all users in this project.\n` +
      `Users will be able to log in immediately after reactivation.${suspensionInfo}\n\n` +
      `Are you sure you want to proceed?`
    );

    if (!confirm) return;

    try {
      await projectService.activate(project.id);

      toastService.success(
        'Project Reactivated',
        `Project "${project.name}" has been reactivated. All users can now log in normally.`
      );

      await loadData(true);
    } catch (error) {
      console.error('Error reactivating project:', error);
      toastService.error(
        'Reactivation Failed',
        error instanceof Error ? error.message : 'Failed to reactivate project. Please try again.'
      );
    }
  };

  const handleDeleteProject = (project: Project) => {
    setSelectedProject(project);
    setShowDeleteConfirmation(true);
  };

  const confirmDeleteProject = async () => {
    if (!selectedProject) return;

    setIsDeletingProject(true);

    try {
      const result = await projectService.delete(
        selectedProject.id,
        currentUser?.id,
        'Deleted by Super Admin'
      );

      if (result.success) {
        toastService.success(
          'Project Deleted',
          `Project "${result.project_name || selectedProject.name}" has been permanently deleted.`
        );

        // Close modal and refresh data
        setShowDeleteConfirmation(false);
        setSelectedProject(null);
        await loadData(true);
      } else {
        toastService.error(
          'Delete Failed',
          result.error || 'Failed to delete project. Please try again.'
        );
      }
    } catch (error) {
      console.error('Error deleting project:', error);
      toastService.error(
        'Delete Failed',
        error instanceof Error ? error.message : 'An unexpected error occurred while deleting the project.'
      );
    } finally {
      setIsDeletingProject(false);
    }
  };

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, GIF, etc.)');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('File size must be less than 5MB');
      return;
    }

    try {
      setIsUploadingLogo(true);

      // Upload to Supabase Storage (supports images via MIME type)
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const baseName = (formData.name || 'project').replace(/\s+/g, '_');
      const fileExtension = file.name.split('.').pop() || 'png';
      const filename = `logo_${baseName}_${timestamp}.${fileExtension}`;

      const uploadResult = await PDFStorageService.uploadPDFAndGetUrl(file, filename, {
        mimeType: file.type || 'image/png',
        replaceExisting: true
      });

      if (!uploadResult.success || !uploadResult.downloadUrl) {
        throw new Error(uploadResult.error || 'Upload failed');
      }

      // Update form data
      setFormData(prev => ({
        ...prev,
        logo_url: uploadResult.downloadUrl || ''
      }));

      alert('✅ Logo uploaded successfully!');
    } catch (error) {
      console.error('Error uploading logo:', error);
      alert('❌ Failed to upload logo. Please try again.');
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      invoice_prefix: '',
      company_address: '',
      company_email: '',
      company_phone: '',
      logo_url: '',
      plan_tier_id: '',
      admin_email: '',
      admin_full_name: ''
    });
  };

  const handleCreateProject = async () => {
    try {
      setIsCreatingProject(true);

      // Validate required fields
      if (!formData.name || !formData.admin_email || !formData.admin_full_name) {
        alert('Please fill in all required fields');
        setIsCreatingProject(false);
        return;
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.admin_email)) {
        alert('Please enter a valid email address');
        setIsCreatingProject(false);
        return;
      }

      // Get plan tier details if selected to set correct user limits
      let maxConsultants = 10; // Default limits
      let maxEmployees = 10;

      if (formData.plan_tier_id) {
        try {
          const selectedTier = availableTiers.find(tier => tier.id === formData.plan_tier_id);
          if (selectedTier) {
            maxConsultants = selectedTier.max_consultants || 10;
            maxEmployees = selectedTier.max_employees || 10;
            console.log(`📋 Setting project limits from plan tier "${selectedTier.name}": ${maxConsultants} consultants, ${maxEmployees} employees`);
          }
        } catch (error) {
          console.warn('Failed to get plan tier details, using default limits:', error);
        }
      }

      const projectData = {
        name: formData.name,
        display_name: formData.name, // set display_name = name for backward compatibility
        description: formData.description,
        invoice_prefix: formData.invoice_prefix,
        company_address: formData.company_address,
        company_email: formData.company_email,
        company_phone: formData.company_phone,
        logo_url: formData.logo_url,
        max_consultants: maxConsultants,
        max_employees: maxEmployees,
        is_active: true,
      };

      // 1) Create project (no non-existent columns)
      const newProject = await projectService.create(projectData);

      // 2) Send invitation to admin user
      try {
        const invitationResult = await AuthInviteService.inviteUserToProject({
          email: formData.admin_email,
          full_name: formData.admin_full_name,
          project_id: newProject.id,
          role: 'admin'
        });

        if (!invitationResult.success) {
          throw new Error(invitationResult.error || 'Failed to send invitation');
        }

        console.log('✅ Admin invitation sent successfully');
      } catch (e: any) {
        console.error('Error sending admin invitation:', e);
        alert('Project created, but failed to send admin invitation: ' + (e?.message || 'Unknown error'));
      }

      // 3) Assign selected plan tier via subscription if provided
      if (formData.plan_tier_id) {
        try {
          await subscriptionService.createSubscriptionForProject(newProject.id, formData.plan_tier_id, new Date());
        } catch (e: any) {
          console.error('Error creating initial subscription:', e);
          alert('Project created, but failed to create initial subscription: ' + (e?.message || 'Unknown error'));
        }
      }

      alert('✅ Project created successfully!');
      setShowCreateProject(false);
      resetForm();
      await loadData(true);
      await refreshProjects();
    } catch (error) {
      console.error('Error creating project:', error);
      alert('❌ Failed to create project. Please try again.');
    } finally {
      setIsCreatingProject(false);
    }
  };

  const getProjectAdmins = (projectId: string) => {
    return users.filter(user => user.project_id === projectId && user.role === 'admin');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-64">
        <div className="text-gray-600">Loading projects...</div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Projects Header */}
      <div className="bg-white rounded-lg shadow-sm p-6">
        <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Projects Management</h2>
            <p className="text-gray-600 mt-2">Manage projects, users, and system settings</p>
          </div>
          {/* Group 1: Header Controls - Vertical on mobile, horizontal on desktop */}
          <div className="flex flex-col md:flex-row md:items-center gap-3 md:space-x-3">
            <span className="text-sm text-gray-500">
              Last updated: {formatLastUpdated(lastUpdated)}
            </span>
            <button
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="flex items-center justify-center space-x-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50 w-full md:w-auto"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              onClick={handleSyncSubscriptionLimits}
              disabled={isRefreshing}
              className="flex items-center justify-center space-x-2 px-4 py-2 bg-orange-100 text-orange-700 rounded-lg hover:bg-orange-200 transition-colors disabled:opacity-50 w-full md:w-auto"
              title="Sync subscription caps with plan tier limits"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Sync Limits</span>
            </button>
            <button
              onClick={() => setShowCreateProject(true)}
              className="flex items-center justify-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors w-full md:w-auto"
            >
              <Plus className="h-4 w-4" />
              <span>Create Project</span>
            </button>
          </div>
        </div>
      </div>

      {/* Projects Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <Building className="h-8 w-8 text-blue-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Total Projects</p>
              <p className="text-2xl font-bold text-gray-900">{projects.length}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <CheckCircle className="h-8 w-8 text-green-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Active Projects</p>
              <p className="text-2xl font-bold text-gray-900">
                {projects.filter(p => p.is_active).length}
              </p>
              <p className="text-xs text-green-600">Users can login normally</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center">
            <XCircle className="h-8 w-8 text-red-600" />
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Suspended Projects</p>
              <p className="text-2xl font-bold text-gray-900">
                {projects.filter(p => !p.is_active).length}
              </p>
              <p className="text-xs text-red-600">Login blocked</p>
            </div>
          </div>
        </div>
      </div>

      {/* Projects Table */}
      <div className="bg-white shadow rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex flex-col space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-medium text-gray-900">Projects</h3>
              <div className="text-sm text-gray-500">
                Showing {filteredProjects.length} of {projects.length} projects
              </div>
            </div>

            {/* Search and Filter Controls - Group 2: Vertical on mobile, horizontal on desktop */}
            <div className="flex flex-col md:flex-row gap-4">
              {/* Search Bar */}
              <div className="flex-1 relative w-full md:w-auto">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Search className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  type="text"
                  placeholder="Search by name, display name, or invoice prefix..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="block w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Filter Buttons - Vertical on mobile, horizontal on desktop */}
              <div className="flex flex-col md:flex-row gap-2 md:gap-2 w-full md:w-auto">
                <button
                  onClick={() => setFilterStatus('all')}
                  className={`w-full md:w-auto px-4 py-3 md:py-2 rounded-lg font-medium text-base md:text-sm transition-colors ${
                    filterStatus === 'all'
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  All Projects
                </button>
                <button
                  onClick={() => setFilterStatus('active')}
                  className={`w-full md:w-auto px-4 py-3 md:py-2 rounded-lg font-medium text-base md:text-sm transition-colors ${
                    filterStatus === 'active'
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Active
                </button>
                <button
                  onClick={() => setFilterStatus('suspended')}
                  className={`w-full md:w-auto px-4 py-3 md:py-2 rounded-lg font-medium text-base md:text-sm transition-colors ${
                    filterStatus === 'suspended'
                      ? 'bg-red-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Suspended
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Project
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Admins
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Plan Tier
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  User Limits & Usage
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Details
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredProjects.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <div className="text-gray-500">
                      {isLoading ? 'Loading projects...' : searchQuery || filterStatus !== 'all' ? 'No projects match your filters' : 'No projects found'}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredProjects.map((project) => {
                  console.log('🔍 Rendering project:', project);
                const admins = getProjectAdmins(project.id);
                const limits = projectLimits.find(l => l.project_id === project.id);
                const subscription = projectSubscriptions.get(project.id);
                const tier = subscription?.tier;

                return (
                  <tr key={project.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="flex-shrink-0 h-10 w-10">
                          <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center">
                            <Building className="h-6 w-6 text-blue-600" />
                          </div>
                        </div>
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">
                            {project.name}
                          </div>
                          <div className="text-sm text-gray-500">
                            {project.invoice_prefix || ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                        project.is_active && !project.suspended_at
                          ? 'bg-green-100 text-green-800'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {project.is_active && !project.suspended_at ? 'Active' : 'Suspended'}
                      </span>
                      {project.is_active && !project.suspended_at && (
                        <div className="text-xs text-green-600 mt-1">Users can login normally</div>
                      )}
                      {(!project.is_active || project.suspended_at) && (
                        <div className="text-xs text-red-600 mt-1">Login blocked</div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {admins.length > 0 ? (
                        <div>
                          {admins.slice(0, 2).map(admin => (
                            <div key={admin.id} className="text-sm">
                              {admin.full_name}
                            </div>
                          ))}
                          {admins.length > 2 && (
                            <div className="text-xs text-gray-500">
                              +{admins.length - 2} more
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400">No admins assigned</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {tier ? (
                        <div>
                          <div className="font-medium">{tier.name}</div>
                          <div className="text-xs text-gray-500">
                            {(() => {
                              const { price, currency } = getPlanTierPriceAndCurrency({
                                price_usd: tier.price_usd || 0,
                                price_inr: tier.price_inr || 0,
                                currency: tier.currency
                              });
                              const symbol = currency === 'INR' ? '₹' : '$';
                              return `${symbol}${price}/${tier.billing_period}`;
                            })()}
                          </div>
                        </div>
                      ) : (
                        <span className="text-gray-400">No subscription</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {limits ? (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-gray-500">Consultants:</span>
                            <span className="text-xs font-medium">
                              {limits.current_consultants}/{limits.max_consultants}
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-1.5">
                            <div
                              className={`h-1.5 rounded-full ${
                                (limits.current_consultants / limits.max_consultants) > 0.8
                                  ? 'bg-red-500'
                                  : (limits.current_consultants / limits.max_consultants) > 0.6
                                    ? 'bg-yellow-500'
                                    : 'bg-green-500'
                              }`}
                              style={{
                                width: `${Math.min((limits.current_consultants / limits.max_consultants) * 100, 100)}%`
                              }}
                            ></div>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-gray-500">Employees:</span>
                            <span className="text-xs font-medium">
                              {limits.current_employees}/{limits.max_employees}
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-1.5">
                            <div
                              className={`h-1.5 rounded-full ${
                                (limits.current_employees / limits.max_employees) > 0.8
                                  ? 'bg-red-500'
                                  : (limits.current_employees / limits.max_employees) > 0.6
                                    ? 'bg-yellow-500'
                                    : 'bg-green-500'
                              }`}
                              style={{
                                width: `${Math.min((limits.current_employees / limits.max_employees) * 100, 100)}%`
                              }}
                            ></div>
                          </div>
                        </div>
                      ) : (
                        <span className="text-gray-400">No limits set</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => {
                            setSelectedProject(project);
                            setShowProjectDetails(true);
                          }}
                          className="text-blue-600 hover:text-blue-900 p-2 rounded-lg hover:bg-blue-50 transition-colors"
                          title="View Project Details"
                        >
                          <Eye className="h-5 w-5" />
                        </button>
                        {(!project.is_active || project.suspended_at) && (
                          <button
                            onClick={() => handleActivateProject(project)}
                            className="text-green-600 hover:text-green-900 p-2 rounded-lg hover:bg-green-50 transition-colors"
                            title="Reactivate Project"
                          >
                            <CheckCircle className="h-5 w-5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteProject(project)}
                          className="text-red-600 hover:text-red-900 p-2 rounded-lg hover:bg-red-50 transition-colors"
                          title="Delete Project"
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden space-y-4">
          {filteredProjects.length === 0 ? (
            <div className="bg-white rounded-lg shadow p-6 text-center">
              <div className="text-gray-500">
                {isLoading ? 'Loading projects...' : searchQuery || filterStatus !== 'all' ? 'No projects match your filters' : 'No projects found'}
              </div>
            </div>
          ) : (
            filteredProjects.map((project) => {
              const admins = getProjectAdmins(project.id);
              const limits = projectLimits.find(l => l.project_id === project.id);
              const subscription = projectSubscriptions.get(project.id);
              const tier = subscription?.tier;

              return (
                <div key={project.id} className="bg-white rounded-lg shadow border border-gray-200 p-4 space-y-3">
                  {/* Project Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="h-10 w-10 rounded-lg bg-blue-100 flex items-center justify-center flex-shrink-0">
                        <Building className="h-6 w-6 text-blue-600" />
                      </div>
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {project.name}
                        </div>
                        <div className="text-xs text-gray-500">
                          {project.invoice_prefix || ''}
                        </div>
                      </div>
                    </div>
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                      project.is_active && !project.suspended_at
                        ? 'bg-green-100 text-green-800'
                        : 'bg-red-100 text-red-800'
                    }`}>
                      {project.is_active && !project.suspended_at ? 'Active' : 'Suspended'}
                    </span>
                  </div>

                  {/* Plan Tier */}
                  <div className="border-t pt-3">
                    <div className="text-xs text-gray-500 mb-1">Plan Tier</div>
                    {tier ? (
                      <div>
                        <div className="text-sm font-medium text-gray-900">{tier.name}</div>
                        <div className="text-xs text-gray-500">
                          {(() => {
                            const { price, currency } = getPlanTierPriceAndCurrency({
                              price_usd: tier.price_usd || 0,
                              price_inr: tier.price_inr || 0,
                              currency: tier.currency
                            });
                            const symbol = currency === 'INR' ? '₹' : '$';
                            return `${symbol}${price}/${tier.billing_period}`;
                          })()}
                        </div>
                      </div>
                    ) : project.plan_tier_id ? (
                      <span className="text-orange-600 text-xs">Tier not found</span>
                    ) : (
                      <span className="text-gray-400 text-sm">No subscription</span>
                    )}
                  </div>

                  {/* Admins */}
                  <div className="border-t pt-3">
                    <div className="text-xs text-gray-500 mb-1">Admins</div>
                    {admins.length > 0 ? (
                      <div className="space-y-1">
                        {admins.slice(0, 2).map(admin => (
                          <div key={admin.id} className="text-sm text-gray-900">
                            {admin.full_name}
                          </div>
                        ))}
                        {admins.length > 2 && (
                          <div className="text-xs text-gray-500">
                            +{admins.length - 2} more
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-gray-400 text-sm">No admins assigned</span>
                    )}
                  </div>

                  {/* User Limits */}
                  {limits && (
                    <div className="border-t pt-3">
                      <div className="text-xs text-gray-500 mb-2">User Limits & Usage</div>
                      <div className="space-y-2">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs text-gray-600">Consultants:</span>
                            <span className="text-xs font-medium">
                              {limits.current_consultants}/{limits.max_consultants}
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-1.5">
                            <div
                              className={`h-1.5 rounded-full ${
                                (limits.current_consultants / limits.max_consultants) > 0.8
                                  ? 'bg-red-500'
                                  : (limits.current_consultants / limits.max_consultants) > 0.6
                                    ? 'bg-yellow-500'
                                    : 'bg-green-500'
                              }`}
                              style={{
                                width: `${Math.min((limits.current_consultants / limits.max_consultants) * 100, 100)}%`
                              }}
                            ></div>
                          </div>
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-xs text-gray-600">Employees:</span>
                            <span className="text-xs font-medium">
                              {limits.current_employees}/{limits.max_employees}
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-1.5">
                            <div
                              className={`h-1.5 rounded-full ${
                                (limits.current_employees / limits.max_employees) > 0.8
                                  ? 'bg-red-500'
                                  : (limits.current_employees / limits.max_employees) > 0.6
                                    ? 'bg-yellow-500'
                                    : 'bg-green-500'
                              }`}
                              style={{
                                width: `${Math.min((limits.current_employees / limits.max_employees) * 100, 100)}%`
                              }}
                            ></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="border-t pt-3 space-y-2">
                    <button
                      onClick={() => {
                        setSelectedProject(project);
                        setShowProjectDetails(true);
                      }}
                      className="w-full px-3 py-2 text-sm text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors flex items-center justify-center space-x-2"
                    >
                      <Eye className="h-4 w-4" />
                      <span>View Details</span>
                    </button>
                    {(!project.is_active || project.suspended_at) && (
                      <button
                        onClick={() => handleActivateProject(project)}
                        className="w-full px-3 py-2 text-sm text-green-600 bg-green-50 rounded-lg hover:bg-green-100 transition-colors flex items-center justify-center space-x-2"
                      >
                        <CheckCircle className="h-4 w-4" />
                        <span>Reactivate Project</span>
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteProject(project)}
                      className="w-full px-3 py-2 text-sm text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors flex items-center justify-center space-x-2"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>Delete Project</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Create Project Modal */}
      {showCreateProject && (
        <>
          {console.log('🔍 Rendering CreateProjectModal with tiers:', availableTiers)}
          <CreateProjectModal
          isOpen={showCreateProject}
          onClose={() => {
            setShowCreateProject(false);
            resetForm();
          }}
          formData={formData}
          setFormData={setFormData}
          availableTiers={availableTiers}
          isUploadingLogo={isUploadingLogo}
          onLogoUpload={handleLogoUpload}
          onSubmit={handleCreateProject}
          isCreatingProject={isCreatingProject}
        />
        </>
      )}

      {/* Project Settings Modal */}
      {showProjectSettings && selectedProject && (
        <ProjectSettings
          project={selectedProject}
          isModal={true}
          hideSubscriptionSection={true}
          onClose={() => {
            setShowProjectSettings(false);
            setSelectedProject(null);
          }}
          onUpdate={async () => {
            await loadData(true);
            setShowProjectSettings(false);
            setSelectedProject(null);
          }}
        />
      )}

      {/* Project Details Modal (Read-Only) */}
      {showProjectDetails && selectedProject && (() => {
        const subscription = projectSubscriptions.get(selectedProject.id);
        const tier = subscription?.tier;
        return (
          <ProjectDetailsModal
            project={selectedProject}
            planTier={tier}
            adminCount={getProjectAdmins(selectedProject.id).length}
            onClose={() => {
              setShowProjectDetails(false);
              setSelectedProject(null);
            }}
          />
        );
      })()}

      {/* Delete Project Confirmation Modal */}
      {showDeleteConfirmation && selectedProject && (
        <DeleteProjectModal
          project={selectedProject}
          onClose={() => {
            setShowDeleteConfirmation(false);
            setSelectedProject(null);
          }}
          onConfirm={confirmDeleteProject}
          isDeleting={isDeletingProject}
        />
      )}
    </div>
  );
}


import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { projectService } from '../services/projectService';
import { useAuth } from './AuthContext';
import type { Project } from '../types/database';

interface ProjectContextType {
  currentProject: Project | null;
  availableProjects: Project[];
  isLoading: boolean;
  error: string | null;
  setCurrentProject: (project: Project | null) => void;
  refreshProjects: () => Promise<void>;
  isSuperAdmin: boolean;
  canAccessProject: (projectId: string) => boolean;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

interface ProjectProviderProps {
  children: ReactNode;
}

export function ProjectProvider({ children }: ProjectProviderProps) {
  const { currentUser } = useAuth();
  const [currentProject, setCurrentProjectState] = useState<Project | null>(null);
  const [availableProjects, setAvailableProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isSuperAdmin = currentUser?.role === 'super_admin';

  // Check if user can access a specific project
  const canAccessProject = (projectId: string): boolean => {
    if (isSuperAdmin) return true;
    return currentUser?.project_id === projectId;
  };

  // Load available projects based on user role
  const loadProjects = async () => {
    if (!currentUser) {
      console.log('🔍 ProjectContext: No currentUser, skipping project load');
      return;
    }

    console.log('🔍 ProjectContext: Loading projects for user:', {
      email: currentUser.email,
      role: currentUser.role,
      project_id: currentUser.project_id,
      isSuperAdmin
    });

    try {
      setIsLoading(true);
      setError(null);

      if (isSuperAdmin) {
        console.log('🔍 ProjectContext: Loading projects for super admin');
        // Super admin can see all active projects
        const projects = await projectService.getActive();
        console.log('🔍 ProjectContext: Super admin projects loaded:', projects.length);
        setAvailableProjects(projects);

        // If no current project is set, default to ATEK project
        if (!currentProject && projects.length > 0) {
          const atekProject = projects.find(p => p.name === 'atek-it-inc') || projects[0];
          console.log('🔍 ProjectContext: Setting default project for super admin:', atekProject.name);
          setCurrentProjectState(atekProject);
          localStorage.setItem('currentProjectId', atekProject.id);
        }
      } else if (currentUser.project_id) {
        console.log('🔍 ProjectContext: Loading project for regular user, project_id:', currentUser.project_id);
        // Regular users can only see their assigned project
        const project = await projectService.getById(currentUser.project_id);
        console.log('🔍 ProjectContext: Project loaded:', project);
        if (project && project.is_active) {
          console.log('🔍 ProjectContext: Setting user project:', project.name);
          setAvailableProjects([project]);
          setCurrentProjectState(project);
          localStorage.setItem('currentProjectId', project.id);
        } else {
          console.error('🔍 ProjectContext: User project not found or inactive');
          setError('Your assigned project is not available or has been deactivated.');
        }
      } else {
        console.error('🔍 ProjectContext: No project_id found for user');
        setError('No project assigned to your account.');
      }
    } catch (err) {
      console.error('🔍 ProjectContext: Error loading projects:', err);
      setError('Failed to load projects. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Set current project with persistence
  const setCurrentProject = (project: Project | null) => {
    if (project && !canAccessProject(project.id)) {
      console.warn('User does not have access to project:', project.id);
      return;
    }

    setCurrentProjectState(project);
    if (project) {
      localStorage.setItem('currentProjectId', project.id);
    } else {
      localStorage.removeItem('currentProjectId');
    }
  };

  // Refresh projects list
  const refreshProjects = async () => {
    await loadProjects();
  };

  // Load projects when user changes
  useEffect(() => {
    if (currentUser) {
      loadProjects();
    } else {
      setCurrentProjectState(null);
      setAvailableProjects([]);
      setIsLoading(false);
      localStorage.removeItem('currentProjectId');
    }
  }, [currentUser]);

  // Restore current project from localStorage on mount
  useEffect(() => {
    const savedProjectId = localStorage.getItem('currentProjectId');
    if (savedProjectId && availableProjects.length > 0 && !currentProject) {
      const savedProject = availableProjects.find(p => p.id === savedProjectId);
      if (savedProject && canAccessProject(savedProject.id)) {
        setCurrentProjectState(savedProject);
      }
    }
  }, [availableProjects]);

  const value: ProjectContextType = {
    currentProject,
    availableProjects,
    isLoading,
    error,
    setCurrentProject,
    refreshProjects,
    isSuperAdmin,
    canAccessProject
  };

  return (
    <ProjectContext.Provider value={value}>
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  const context = useContext(ProjectContext);
  if (context === undefined) {
    throw new Error('useProject must be used within a ProjectProvider');
  }
  return context;
}

// Hook for getting current project ID (commonly used in services)
export function useCurrentProjectId(): string | null {
  const { currentProject } = useProject();
  return currentProject?.id || null;
}

// Hook for project-aware operations
export function useProjectAware() {
  const { currentProject, isSuperAdmin, canAccessProject } = useProject();
  
  return {
    currentProjectId: currentProject?.id || null,
    currentProject,
    isSuperAdmin,
    canAccessProject,
    requiresProject: !currentProject,
    projectPrefix: currentProject?.invoice_prefix || 'ATEK'
  };
}

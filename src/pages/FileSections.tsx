import React, { useState, useEffect, useMemo } from 'react';
import {
  FolderOpen,
  File,
  Download,
  Trash2,
  Search,
  RefreshCw,
  Users,
  FileText,
  HardDrive,
  Filter,
  Eye,
  Calendar,
  User
} from 'lucide-react';
import { FileManagementService, type FileDirectory, type FileSectionData, type HierarchicalDirectory } from '../services/fileManagementService';
import { useProject } from '../context/ProjectContext';
import type { FileAttachment } from '../types/database';

export default function FileSections() {
  const { currentProject } = useProject();
  const [fileSectionData, setFileSectionData] = useState<FileSectionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [documentTypeFilter, setDocumentTypeFilter] = useState<string[]>([]);

  // New hierarchical navigation state
  const [currentLevel, setCurrentLevel] = useState<'category' | 'person' | 'files'>('category');
  const [selectedCategory, setSelectedCategory] = useState<HierarchicalDirectory | null>(null);
  const [selectedPersonHierarchical, setSelectedPersonHierarchical] = useState<HierarchicalDirectory | null>(null);
  const [selectedDirectory, setSelectedDirectory] = useState<FileDirectory | null>(null);

  // Computed filtered directories based on search
  const filteredDirectories = useMemo(() => {
    if (!fileSectionData?.directories) return [];

    let filtered = fileSectionData.directories;

    // Filter by search term
    if (searchTerm) {
      filtered = filtered.filter(dir =>
        dir.personName.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    return filtered;
  }, [fileSectionData?.directories, searchTerm]);



  // Filtered hierarchical directories based on search and document type
  const filteredHierarchicalDirectories = useMemo(() => {
    if (!fileSectionData?.hierarchicalDirectories) return [];

    const searchLower = searchTerm.toLowerCase();

    return fileSectionData.hierarchicalDirectories.map(category => {
      let filteredChildren = category.children || [];

      // Apply search filter - now searches both person names and file names
      if (searchTerm) {
        filteredChildren = filteredChildren.filter(person => {
          // Check if person name matches
          const personNameMatches = person.name.toLowerCase().includes(searchLower);

          // Check if any file name matches
          const fileNameMatches = person.files?.some(file =>
            file.file_name.toLowerCase().includes(searchLower)
          ) || false;

          return personNameMatches || fileNameMatches;
        });
      }

      // Apply document type filter
      if (documentTypeFilter.length > 0) {
        filteredChildren = filteredChildren.map(person => {
          const filteredFiles = person.files?.filter(file =>
            documentTypeFilter.includes(file.entity_type)
          ) || [];

          return {
            ...person,
            files: filteredFiles,
            totalFiles: filteredFiles.length
          };
        }).filter(person => person.totalFiles > 0);
      }

      return {
        ...category,
        children: filteredChildren,
        totalFiles: filteredChildren.reduce((sum, person) => sum + person.totalFiles, 0)
      };
    }).filter(category => category.children && category.children.length > 0);
  }, [fileSectionData?.hierarchicalDirectories, searchTerm, documentTypeFilter]);

  // Get all matching files for direct search results
  const searchMatchingFiles = useMemo(() => {
    if (!searchTerm || !fileSectionData?.hierarchicalDirectories) return [];

    const searchLower = searchTerm.toLowerCase();
    const matchingFiles: Array<{
      file: any;
      personName: string;
      categoryName: string;
      categoryType: string;
    }> = [];

    fileSectionData.hierarchicalDirectories.forEach(category => {
      category.children?.forEach(person => {
        person.files?.forEach(file => {
          const fileNameMatches = file.file_name.toLowerCase().includes(searchLower);
          const personNameMatches = person.name.toLowerCase().includes(searchLower);

          if (fileNameMatches || personNameMatches) {
            // Apply document type filter if active
            if (documentTypeFilter.length === 0 || documentTypeFilter.includes(file.entity_type)) {
              matchingFiles.push({
                file,
                personName: person.name,
                categoryName: category.name,
                categoryType: category.categoryType || 'unknown'
              });
            }
          }
        });
      });
    });

    return matchingFiles;
  }, [fileSectionData?.hierarchicalDirectories, searchTerm, documentTypeFilter]);

  // Load file data
  const loadFileData = async () => {
    try {
      setLoading(true);
      setError(null);
      // Load data filtered by current project
      const data = await FileManagementService.getFilesHierarchical(undefined, currentProject?.id);
      setFileSectionData(data);
    } catch (err) {
      console.error('Error loading file data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load files');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFileData();
  }, []); // Remove searchTerm dependency to avoid unnecessary API calls

  // Navigation functions for hierarchical view
  const handleCategoryClick = (category: HierarchicalDirectory) => {
    setSelectedCategory(category);
    setCurrentLevel('person');
  };

  const handlePersonClick = (person: HierarchicalDirectory) => {
    setSelectedPersonHierarchical(person);
    setCurrentLevel('files');
  };

  const handleBackToCategories = () => {
    setSelectedCategory(null);
    setSelectedPersonHierarchical(null);
    setCurrentLevel('category');
  };

  const handleBackToPersons = () => {
    setSelectedPersonHierarchical(null);
    setCurrentLevel('person');
  };

  // Handle file view/preview
  const handleView = (file: FileAttachment) => {
    if (file.file_path.includes('placeholder')) {
      alert('This file has a placeholder URL and cannot be viewed. Please regenerate the PDF through the appropriate page.');
      return;
    }
    window.open(file.file_path, '_blank');
  };

  // Handle file download
  const handleDownload = (file: FileAttachment) => {
    if (file.file_path.includes('placeholder')) {
      alert('This file has a placeholder URL and cannot be downloaded. Please regenerate the PDF through the appropriate page.');
      return;
    }

    // Create a temporary link element to trigger download
    const link = document.createElement('a');
    link.href = file.file_path;
    link.download = file.file_name;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Handle file deletion
  const handleDelete = async (file: FileAttachment) => {
    if (!confirm(`Are you sure you want to delete "${file.file_name}"?`)) {
      return;
    }

    try {
      const result = await FileManagementService.deleteFile(file);
      if (result.success) {
        alert('File deleted successfully!');
        loadFileData(); // Refresh the data
      } else {
        alert(`Failed to delete file: ${result.error}`);
      }
    } catch (error) {
      console.error('Error deleting file:', error);
      alert('Failed to delete file. Please try again.');
    }
  };





  // Format file size
  const formatFileSize = (bytes?: number): string => {
    if (!bytes) return 'Unknown';
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
  };

  // Format date
  const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleDateString();
  };



  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex items-center space-x-2">
          <RefreshCw className="h-6 w-6 animate-spin text-blue-600" />
          <span className="text-lg">Loading files...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6">
        <div className="flex items-center space-x-2 text-red-800">
          <FileText className="h-5 w-5" />
          <span className="font-medium">Error loading files</span>
        </div>
        <p className="mt-2 text-red-700">{error}</p>
        <button
          onClick={loadFileData}
          className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }



  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between bg-white rounded-lg shadow-sm p-6 border border-gray-200">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">File Management</h1>
          <p className="mt-2 text-base text-gray-600">
            Manage all generated documents organized by person and document type
          </p>
        </div>
        <div className="mt-6 sm:mt-0 flex flex-wrap gap-3">
          <button
            onClick={loadFileData}
            className="inline-flex items-center px-6 py-3 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all duration-200"
          >
            <RefreshCw className="h-5 w-5 mr-2" />
            Refresh Data
          </button>
        </div>
      </div>



      {/* Search and Filter */}
      <div className="bg-white shadow-lg rounded-xl p-8 border border-gray-200">
        <div className="mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Search & Filter</h2>
          <p className="text-sm text-gray-600">Find specific documents and people by searching names or file contents</p>
        </div>

        <div className="max-w-md">
          <label htmlFor="search" className="block text-sm font-semibold text-gray-700 mb-3">
            Search by Person Name or File Name
          </label>
          <div className="relative rounded-lg shadow-sm">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search className="h-6 w-6 text-gray-400" />
            </div>
            <input
              type="text"
              id="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="focus:ring-2 focus:ring-blue-500 focus:border-blue-500 block w-full pl-12 pr-4 py-4 text-base border-gray-300 rounded-lg placeholder-gray-400 transition-all duration-200"
              placeholder="Search consultants, employees, or companies..."
            />
          </div>
        </div>

        {/* Document Type Filters */}
        <div className="mt-8 pt-6 border-t border-gray-200">
          <label className="block text-sm font-semibold text-gray-700 mb-4">
            Filter by Document Type
          </label>
          <div className="flex flex-wrap gap-4">
            {[
              { value: 'invoice', label: 'Invoices', color: 'blue', icon: '📄' },
              { value: 'employee_salary', label: 'Salary', color: 'green', icon: '💰' },
              { value: 'consultant_payment', label: 'Payments', color: 'purple', icon: '💳' },
              { value: 'advance', label: 'Advances', color: 'orange', icon: '🏦' }
            ].map((type) => {
              const isSelected = documentTypeFilter.includes(type.value);
              return (
                <button
                  key={type.value}
                  onClick={() => {
                    if (isSelected) {
                      setDocumentTypeFilter(prev => prev.filter(t => t !== type.value));
                    } else {
                      setDocumentTypeFilter(prev => [...prev, type.value]);
                    }
                  }}
                  className={`px-6 py-3 rounded-xl text-sm font-semibold transition-all duration-200 transform hover:scale-105 ${
                    isSelected
                      ? `bg-${type.color}-100 text-${type.color}-800 border-2 border-${type.color}-300 shadow-md`
                      : 'bg-gray-100 text-gray-700 border-2 border-transparent hover:bg-gray-200 hover:shadow-sm'
                  }`}
                >
                  <span className="mr-2">{type.icon}</span>
                  {type.label}
                  {isSelected && (
                    <span className="ml-2 text-xs">✓</span>
                  )}
                </button>
              );
            })}
            {documentTypeFilter.length > 0 && (
              <button
                onClick={() => setDocumentTypeFilter([])}
                className="px-6 py-3 rounded-xl text-sm font-semibold bg-red-100 text-red-800 border-2 border-red-300 hover:bg-red-200 transition-all duration-200 transform hover:scale-105 shadow-sm"
              >
                <span className="mr-2">🗑️</span>
                Clear All
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Search Results - Direct File Links */}
      {searchTerm && searchMatchingFiles.length > 0 && (
        <div className="bg-white shadow-lg rounded-xl border border-gray-200 mb-6">
          <div className="px-8 py-6 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-blue-100 rounded-t-xl">
            <h3 className="text-xl font-bold text-gray-900">
              Direct File Results ({searchMatchingFiles.length})
              <span className="text-base font-normal text-blue-600 ml-3 bg-blue-100 px-3 py-1 rounded-full">
                Filtered by "{searchTerm}"
              </span>
            </h3>
            <p className="text-base text-gray-600 mt-2">
              Click any file to view directly - no navigation required
            </p>
          </div>
          <div className="divide-y divide-gray-200 max-h-96 overflow-y-auto">
            {searchMatchingFiles.map((result, index) => (
              <div
                key={`${result.file.id}-${index}`}
                className="px-6 py-4 hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4 flex-1">
                    <div className="flex-shrink-0">
                      <FileText className="h-8 w-8 text-blue-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-medium text-gray-900 truncate">
                        {result.file.file_name}
                      </h4>
                      <p className="text-sm text-gray-500">
                        {result.personName} • {result.categoryName}
                      </p>
                      <p className="text-xs text-gray-400">
                        {result.file.entity_type} • {new Date(result.file.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handleView(result.file)}
                      className="bg-blue-600 text-white px-3 py-1 rounded text-sm hover:bg-blue-700 transition-colors"
                    >
                      View
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Directory View - Hierarchical */}
        <div className="bg-white shadow-lg rounded-xl border border-gray-200">
          {currentLevel === 'category' && (
            <>
              <div className="px-8 py-6 border-b border-gray-200 bg-gradient-to-r from-gray-50 to-gray-100 rounded-t-xl">
                <h3 className="text-xl font-bold text-gray-900">
                  File Categories ({filteredHierarchicalDirectories.length || 0})
                  {searchTerm && (
                    <span className="text-base font-normal text-blue-600 ml-3 bg-blue-100 px-3 py-1 rounded-full">
                      Filtered by "{searchTerm}"
                    </span>
                  )}
                  {documentTypeFilter.length > 0 && (
                    <span className="text-base font-normal text-purple-600 ml-3 bg-purple-100 px-3 py-1 rounded-full">
                      {documentTypeFilter.length} type{documentTypeFilter.length > 1 ? 's' : ''} selected
                    </span>
                  )}
                </h3>
                <p className="text-base text-gray-600 mt-2">
                  Select a category to view files organized by person
                </p>
              </div>
              <div className="divide-y divide-gray-200">
                {!filteredHierarchicalDirectories.length ? (
                  <div className="px-6 py-12 text-center">
                    <FolderOpen className="mx-auto h-12 w-12 text-gray-400" />
                    <h3 className="mt-2 text-sm font-medium text-gray-900">
                      {searchTerm ? 'No matching files found' : 'No files found'}
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      {searchTerm
                        ? 'Try adjusting your search criteria or clear the search to see all files.'
                        : 'No files have been generated yet. Use the "Generate Missing Files" button to create PDFs for existing records.'
                      }
                    </p>
                  </div>
                ) : (
                  filteredHierarchicalDirectories.map((category) => (
                    <div
                      key={category.name}
                      className="px-6 py-4 hover:bg-gray-50 cursor-pointer transition-colors"
                      onClick={() => handleCategoryClick(category)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="flex-shrink-0">
                            {category.categoryType === 'client' && <HardDrive className="h-8 w-8 text-purple-600" />}
                            {category.categoryType === 'consultant' && <Users className="h-8 w-8 text-blue-600" />}
                            {category.categoryType === 'employee' && <User className="h-8 w-8 text-green-600" />}
                          </div>
                          <div>
                            <h4 className="text-sm font-medium text-gray-900">
                              {category.name}
                            </h4>
                            <p className="text-sm text-gray-500">
                              {category.children?.length || 0} {category.categoryType === 'client' ? 'companies' : 'people'} • {category.totalFiles} files
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            {category.totalFiles} files
                          </span>
                          <Eye className="h-5 w-5 text-gray-400" />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {currentLevel === 'person' && selectedCategory && (
            <>
              <div className="px-6 py-4 border-b border-gray-200">
                <div className="flex items-center space-x-3">
                  <button
                    onClick={handleBackToCategories}
                    className="text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    ← Back to Categories
                  </button>
                  <div>
                    <h3 className="text-lg font-medium text-gray-900">
                      {selectedCategory.name} - {selectedCategory.children?.length || 0} {selectedCategory.categoryType === 'client' ? 'Companies' : 'People'}
                    </h3>
                    <p className="text-sm text-gray-500">
                      Select a {selectedCategory.categoryType === 'client' ? 'company' : 'person'} to view their files
                    </p>
                  </div>
                </div>
              </div>
              <div className="divide-y divide-gray-200">
                {!selectedCategory.children?.length ? (
                  <div className="px-6 py-12 text-center">
                    <FolderOpen className="mx-auto h-12 w-12 text-gray-400" />
                    <h3 className="mt-2 text-sm font-medium text-gray-900">No {selectedCategory.categoryType === 'client' ? 'companies' : 'people'} found</h3>
                    <p className="mt-1 text-sm text-gray-500">
                      No files have been generated for this category yet.
                    </p>
                  </div>
                ) : (
                  selectedCategory.children.map((person) => (
                    <div
                      key={person.name}
                      className="px-6 py-4 hover:bg-gray-50 cursor-pointer transition-colors"
                      onClick={() => handlePersonClick(person)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3">
                          <div className="flex-shrink-0">
                            {selectedCategory.categoryType === 'client' && <HardDrive className="h-8 w-8 text-purple-600" />}
                            {selectedCategory.categoryType === 'consultant' && <Users className="h-8 w-8 text-blue-600" />}
                            {selectedCategory.categoryType === 'employee' && <User className="h-8 w-8 text-green-600" />}
                          </div>
                          <div>
                            <h4 className="text-sm font-medium text-gray-900">
                              {person.name}
                            </h4>
                            <p className="text-sm text-gray-500">
                              {selectedCategory.categoryType === 'client' ? 'Client Company' : (selectedCategory.categoryType === 'consultant' ? 'Consultant' : 'Employee')} • {person.totalFiles} files
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            {person.totalFiles} files
                          </span>
                          <Eye className="h-5 w-5 text-gray-400" />
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {currentLevel === 'files' && selectedPersonHierarchical && (
            <>
              <div className="px-6 py-4 border-b border-gray-200">
                <div className="flex items-center space-x-3">
                  <button
                    onClick={handleBackToPersons}
                    className="text-blue-600 hover:text-blue-800 transition-colors"
                  >
                    ← Back to {selectedCategory?.name}
                  </button>
                  <div>
                    <h3 className="text-lg font-medium text-gray-900">
                      {selectedPersonHierarchical.name}
                    </h3>
                    <p className="text-sm text-gray-500">
                      {selectedCategory?.categoryType === 'client' ? 'Client Company' : (selectedCategory?.categoryType === 'consultant' ? 'Consultant' : 'Employee')} • {selectedPersonHierarchical.files?.length || 0} files
                    </p>
                  </div>
                </div>
              </div>
              <div className="overflow-hidden">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        File Name
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Size
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Created
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {!selectedPersonHierarchical.files?.length ? (
                      <tr>
                        <td colSpan={4} className="px-6 py-12 text-center">
                          <File className="mx-auto h-12 w-12 text-gray-400" />
                          <h3 className="mt-2 text-sm font-medium text-gray-900">No files found</h3>
                          <p className="mt-1 text-sm text-gray-500">
                            No files have been generated for this {selectedCategory?.categoryType === 'client' ? 'company' : 'person'} yet.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      selectedPersonHierarchical.files.map((file) => (
                        <tr key={file.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center">
                              <File className="h-5 w-5 text-gray-400 mr-3" />
                              <div>
                                <div className="text-sm font-medium text-gray-900">
                                  {file.file_name}
                                </div>
                                <div className="text-sm text-gray-500">
                                  {file.entity_type}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {formatFileSize(file.file_size)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            {formatDate(file.created_at)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                            <div className="flex items-center space-x-3">
                              <button
                                onClick={() => handleView(file)}
                                className="text-green-600 hover:text-green-900 transition-colors"
                                title="View file"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => handleDownload(file)}
                                className="text-blue-600 hover:text-blue-900 transition-colors"
                                title="Download file"
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(file)}
                                className="text-red-600 hover:text-red-900 transition-colors"
                                title="Delete file"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

          <div className="bg-white shadow rounded-lg">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">
                File Directories ({filteredDirectories.length})
              </h3>
            </div>
            <div className="divide-y divide-gray-200">
              {filteredDirectories.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <FolderOpen className="mx-auto h-12 w-12 text-gray-400" />
                  <h3 className="mt-2 text-sm font-medium text-gray-900">No directories found</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    {searchTerm
                      ? 'Try adjusting your search criteria.'
                      : 'No files have been generated yet. Use the "Generate Missing Files" button to create PDFs for existing records.'
                    }
                  </p>
                </div>
              ) : (
                filteredDirectories.map((directory) => (
                  <div
                    key={`${directory.personType}_${directory.personName}`}
                    className="px-6 py-4 hover:bg-gray-50 cursor-pointer transition-colors"
                    onClick={() => setSelectedDirectory(directory)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className="flex-shrink-0">
                          {directory.personType === 'consultant' ? (
                            <Users className="h-8 w-8 text-blue-600" />
                          ) : (
                            <User className="h-8 w-8 text-green-600" />
                          )}
                        </div>
                        <div>
                          <h4 className="text-sm font-medium text-gray-900">
                            {directory.personName}
                          </h4>
                          <p className="text-sm text-gray-500">
                            {directory.personType === 'consultant' ? 'Consultant' : 'Employee'} • {directory.totalFiles} files
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                          {directory.totalFiles} files
                        </span>
                        <Eye className="h-5 w-5 text-gray-400" />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )
    </div>
  );
}

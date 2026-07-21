import { useState, useEffect, useMemo } from 'react';

interface UsePaginationProps {
  data: any[];
  itemsPerPage?: number;
  storageKey: string; // Unique key for localStorage persistence
}

interface UsePaginationReturn<T> {
  currentPage: number;
  totalPages: number;
  paginatedData: T[];
  setCurrentPage: (page: number) => void;
  totalItems: number;
  itemsPerPage: number;
}

export function usePagination<T>({
  data,
  itemsPerPage = 15,
  storageKey
}: UsePaginationProps): UsePaginationReturn<T> {
  // Initialize current page from localStorage or default to 1
  const [currentPage, setCurrentPageState] = useState(() => {
    try {
      const saved = localStorage.getItem(`pagination_${storageKey}`);
      return saved ? parseInt(saved, 10) : 1;
    } catch {
      return 1;
    }
  });

  // Calculate total pages
  const totalPages = Math.max(1, Math.ceil(data.length / itemsPerPage));

  // Ensure current page is valid when data changes
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPageState(1);
    }
  }, [currentPage, totalPages]);

  // Save current page to localStorage whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem(`pagination_${storageKey}`, currentPage.toString());
    } catch {
      // Ignore localStorage errors
    }
  }, [currentPage, storageKey]);

  // Calculate paginated data
  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return data.slice(startIndex, endIndex);
  }, [data, currentPage, itemsPerPage]);

  // Function to set current page with validation
  const setCurrentPage = (page: number) => {
    const validPage = Math.max(1, Math.min(page, totalPages));
    setCurrentPageState(validPage);
  };

  return {
    currentPage,
    totalPages,
    paginatedData,
    setCurrentPage,
    totalItems: data.length,
    itemsPerPage
  };
}

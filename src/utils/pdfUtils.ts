/**
 * Utility functions for PDF generation
 */

/**
 * Convert image to data URL for PDF embedding
 * @param imageUrl - URL or path to the image file
 * @returns Promise<string> - Data URL string for the image
 */
export const convertSvgToDataUrl = async (imageUrl: string): Promise<string> => {
  try {
    console.log('🖼️ Converting image to data URL:', imageUrl);
    const response = await fetch(imageUrl);

    // Check if the response is successful and contains an image
    if (!response.ok) {
      console.error('❌ Failed to fetch image, status:', response.status, response.statusText);
      return '';
    }

    // Check content type to ensure it's an image
    const contentType = response.headers.get('content-type');
    if (!contentType || !contentType.startsWith('image/')) {
      console.error('❌ Response is not an image, content-type:', contentType);
      // Special handling for Google Drive URLs that might return HTML
      if (imageUrl.includes('drive.google.com')) {
        console.error('❌ Google Drive URL returned HTML instead of image. The file might not be publicly accessible or the sharing settings are incorrect.');
        console.log('💡 To fix: Make sure the Google Drive file is set to "Anyone with the link can view" and try again.');
      }
      return '';
    }

    // Check if it's an SVG file
    if (imageUrl.toLowerCase().endsWith('.svg') || contentType.includes('svg')) {
      const svgText = await response.text();
      const base64 = btoa(svgText);
      return `data:image/svg+xml;base64,${base64}`;
    } else {
      // Handle other image formats (PNG, JPG, etc.)
      const blob = await response.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          console.log('✅ Successfully converted image to data URL');
          resolve(reader.result as string);
        };
        reader.onerror = (error) => {
          console.error('❌ Error reading blob as data URL:', error);
          reject(error);
        };
        reader.readAsDataURL(blob);
      });
    }
  } catch (error) {
    console.error('❌ Error converting image to data URL:', error);
    return '';
  }
};

/**
 * Optimize image data URL for smaller PDF file sizes
 * @param dataUrl - Original data URL
 * @param maxWidth - Maximum width for the image (default: 150px for better compression)
 * @param quality - JPEG quality (default: 0.75 for better compression)
 * @returns Optimized data URL
 */
export const optimizeImageDataUrl = (dataUrl: string, maxWidth: number = 150, quality: number = 0.75): Promise<string> => {
  return new Promise((resolve) => {
    if (!dataUrl) {
      resolve('');
      return;
    }

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        resolve(dataUrl); // Return original if canvas fails
        return;
      }

      // Calculate optimized dimensions
      let { width, height } = img;
      if (width > maxWidth) {
        const ratio = maxWidth / width;
        width = maxWidth;
        height = height * ratio;
      }

      canvas.width = width;
      canvas.height = height;

      // Check if the original image has transparency by checking if it's PNG or SVG
      const hasTransparency = dataUrl.startsWith('data:image/png') || dataUrl.startsWith('data:image/svg');

      if (hasTransparency) {
        // For transparent images, use PNG to preserve transparency
        ctx.drawImage(img, 0, 0, width, height);
        const optimizedDataUrl = canvas.toDataURL('image/png');
        console.log(`🔧 Optimized transparent image from ${img.width}x${img.height} to ${width}x${height} (PNG)`);
        resolve(optimizedDataUrl);
      } else {
        // For non-transparent images, use JPEG for better compression
        ctx.drawImage(img, 0, 0, width, height);
        const optimizedDataUrl = canvas.toDataURL('image/jpeg', quality);
        console.log(`🔧 Optimized image from ${img.width}x${img.height} to ${width}x${height} (JPEG)`);
        resolve(optimizedDataUrl);
      }
    };

    img.onerror = () => {
      console.warn('⚠️ Failed to optimize image, using original');
      resolve(dataUrl);
    };

    img.src = dataUrl;
  });
};

/**
 * Generate logo HTML for PDF headers
 * @param logoDataUrl - Data URL of the logo
 * @param size - Size of the logo container (default: 120px, restored to original size)
 * @returns HTML string for the logo
 */
export const generateLogoHTML = (logoDataUrl: string, size: number = 120): string => {
  return `
    <div style="height: ${size}px; width: ${size}px; background-color: white; margin-bottom: 16px; display: flex; align-items: center; justify-content: center;">
      ${logoDataUrl ? `<img src="${logoDataUrl}" alt="Company Logo" style="max-height: 100%; max-width: 100%; object-fit: contain;" />` : ''}
    </div>
  `;
};

/**
 * Convert Google Drive sharing URL to direct download URL
 * @param url - Google Drive sharing URL
 * @returns Direct download URL or original URL if not a Google Drive link
 */
export const convertGoogleDriveUrl = (url: string): string => {
  // Check if it's a Google Drive sharing URL
  const driveMatch = url.match(/https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveMatch) {
    const fileId = driveMatch[1];
    const directUrl = `https://drive.google.com/uc?export=download&id=${fileId}`;
    console.log('🔄 Converted Google Drive URL:', url, '→', directUrl);
    return directUrl;
  }
  return url;
};

/**
 * Get the appropriate logo URL for PDF generation with validation
 * @param projectLogoUrl - Logo URL from the project settings
 * @param fallbackLogoUrl - Fallback logo URL (usually from assets)
 * @returns The logo URL to use for PDF generation
 */
export const getLogoUrlForPDF = (projectLogoUrl?: string, fallbackLogoUrl?: string): string => {
  // Validate project logo URL
  if (projectLogoUrl && projectLogoUrl.trim()) {
    // Check if it's a valid URL format
    try {
      new URL(projectLogoUrl);
      // Convert Google Drive URLs to direct download URLs
      const convertedUrl = convertGoogleDriveUrl(projectLogoUrl);
      console.log('🖼️ Using project logo URL:', convertedUrl);
      return convertedUrl;
    } catch (error) {
      console.warn('⚠️ Invalid project logo URL format:', projectLogoUrl, 'falling back to default');
    }
  }

  // Use fallback logo
  console.log('🖼️ Using fallback logo URL:', fallbackLogoUrl);
  return fallbackLogoUrl || '';
};

/**
 * Convert image to data URL with robust error handling and fallback
 * @param imageUrl - URL or path to the image file
 * @param fallbackUrl - Fallback URL to try if the primary fails
 * @returns Promise<string> - Data URL string for the image
 */
export const convertImageToDataUrlWithFallback = async (imageUrl: string, fallbackUrl?: string): Promise<string> => {
  // Convert Google Drive URLs if needed
  const convertedUrl = convertGoogleDriveUrl(imageUrl);

  // Try primary URL first
  let dataUrl = await convertSvgToDataUrl(convertedUrl);

  // If primary failed and we have a fallback, try it
  if (!dataUrl && fallbackUrl && fallbackUrl !== imageUrl) {
    console.log('🔄 Primary logo failed, trying fallback:', fallbackUrl);
    const convertedFallback = convertGoogleDriveUrl(fallbackUrl);
    dataUrl = await convertSvgToDataUrl(convertedFallback);
  }

  return dataUrl;
};

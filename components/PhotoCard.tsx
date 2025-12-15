import React from 'react';

interface PhotoCardProps {
  imageSrc: string;
  caption?: string;
  description?: string;
  rotation?: number;
  className?: string;
  loading?: boolean;
  borderColor?: string;
  borderStyle?: string;
  borderWidth?: number;
}

export const PhotoCard: React.FC<PhotoCardProps> = ({ 
  imageSrc, 
  caption, 
  description,
  rotation = 0, 
  className = "",
  loading = false,
  borderColor = 'transparent',
  borderStyle = 'none',
  borderWidth = 0
}) => {
  
  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent bubbling if card has other interactions
    if (!imageSrc || loading) return;

    const link = document.createElement('a');
    link.href = imageSrc.startsWith('data:') ? imageSrc : `data:image/jpeg;base64,${imageSrc}`;
    
    // Create a safe filename from caption or default
    const safeName = caption 
      ? caption.replace(/[^a-z0-9а-яё]/gi, '_').toLowerCase() 
      : 'fashion-item';
    link.download = `${safeName}-${Date.now()}.png`;
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div 
      className={`relative bg-white p-3 pb-8 shadow-lifted transition-transform duration-300 hover:scale-[1.02] hover:z-40 group break-inside-avoid ${className}`}
      style={{ 
        transform: `rotate(${rotation}deg)`,
        borderColor: borderColor,
        borderStyle: borderStyle,
        borderWidth: `${borderWidth}px`
      }}
    >
      {/* Pin */}
      <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20">
        <div className="w-4 h-4 rounded-full bg-red-600 shadow-sm border border-red-800 relative">
             <div className="absolute top-1 left-1 w-1 h-1 bg-white rounded-full opacity-50"></div>
        </div>
        <div className="w-0.5 h-3 bg-gray-400 mx-auto -mt-1"></div>
      </div>

      {/* Image Container */}
      {/* We use aspect-square only for loading state to preserve layout space, otherwise auto height */}
      <div className={`relative w-full bg-gray-100 mb-3 overflow-hidden border border-gray-200 group-hover:border-gray-300 transition-colors ${loading || !imageSrc ? 'aspect-square' : ''}`}>
        {loading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 bg-gray-50">
            <svg className="animate-spin h-8 w-8 mb-2 text-amber-900/40" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <span className="text-xs font-handwritten text-xl text-amber-900/60">Создаем...</span>
          </div>
        ) : (
          <>
            {imageSrc && (
              <img 
                src={imageSrc.startsWith('data:') ? imageSrc : `data:image/jpeg;base64,${imageSrc}`} 
                alt={caption || "Fashion item"} 
                className="w-full h-auto block"
              />
            )}
            
            {/* Download Button - Overlay on Hover */}
            <button 
                onClick={handleDownload}
                className="absolute bottom-2 right-2 p-2 bg-white/90 rounded-full text-gray-700 opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white hover:text-amber-700 shadow-sm border border-gray-200 z-10"
                title="Скачать изображение"
            >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M12 12.75l-3-3m3 3 3-3m-3 3V3" />
                </svg>
            </button>
          </>
        )}
      </div>

      {/* Caption */}
      {caption && (
        <div className="text-center">
          <h3 className="font-handwritten text-2xl text-gray-800 leading-none">{caption}</h3>
          {description && (
            <p className="font-handwritten text-lg text-gray-500 mt-1 leading-tight">{description}</p>
          )}
        </div>
      )}
    </div>
  );
};
import React, { useState, useRef, useEffect } from 'react';
// @ts-ignore
import html2canvas from 'html2canvas';
import { PhotoCard } from './components/PhotoCard';
import { analyzeOutfitAndSuggest, generateAccessoryImage } from './services/geminiService';
import { AccessorySuggestion, AppState } from './types';

// Helper to convert file to base64
const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      // Remove data URL prefix for API
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = error => reject(error);
  });
};

const App: React.FC = () => {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [mainImage, setMainImage] = useState<string | null>(null);
  const [fullDataUrl, setFullDataUrl] = useState<string | null>(null);
  const [styleDescription, setStyleDescription] = useState<string>("");
  const [accessories, setAccessories] = useState<AccessorySuggestion[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  
  // Customization State
  const [borderConfig, setBorderConfig] = useState({
    style: 'none',
    color: '#8b4513',
    width: 4
  });

  // Audio State
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  // Drag and Drop State
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const dragItem = useRef<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  // Audio Effect
  useEffect(() => {
    if (!audioRef.current) return;

    if (appState === AppState.COMPLETE) {
        audioRef.current.volume = 0.15; // Subtle background volume
        const playPromise = audioRef.current.play();
        if (playPromise !== undefined) {
            playPromise.catch(error => {
                console.log("Audio playback prevented by browser policy:", error);
            });
        }
    } else {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
    }
  }, [appState]);

  const toggleMute = () => {
    if (audioRef.current) {
        // Toggle muted state on element
        audioRef.current.muted = !isMuted;
        setIsMuted(!isMuted);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setAppState(AppState.ANALYZING);
      setErrorMsg(null);
      setAccessories([]);
      setStyleDescription("");

      // Read file for display
      const reader = new FileReader();
      reader.onload = (e) => setFullDataUrl(e.target?.result as string);
      reader.readAsDataURL(file);

      // Read for API
      const base64 = await fileToBase64(file);
      setMainImage(base64);

      // Step 1: Analyze
      const analysis = await analyzeOutfitAndSuggest(base64);
      setStyleDescription(analysis.style);
      setAccessories(analysis.suggestions);
      
      setAppState(AppState.GENERATING_ITEMS);

      // Step 2: Generate Images for suggestions
      const updatedAccessories = [...analysis.suggestions];
      
      // We process them one by one to show progress or Promise.all for speed.
      // Let's do a loop to update state incrementally for better UX.
      for (let i = 0; i < updatedAccessories.length; i++) {
        try {
            const item = updatedAccessories[i];
            const imageBase64 = await generateAccessoryImage(item.visualPrompt);
            
            setAccessories(prev => prev.map(acc => 
                acc.id === item.id 
                ? { ...acc, generatedImage: imageBase64, isLoading: false }
                : acc
            ));
        } catch (err) {
            console.error(`Failed to generate image for ${updatedAccessories[i].name}`, err);
             setAccessories(prev => prev.map(acc => 
                acc.id === updatedAccessories[i].id 
                ? { ...acc, isLoading: false, description: "Не удалось создать изображение" }
                : acc
            ));
        }
      }

      setAppState(AppState.COMPLETE);

    } catch (err) {
      console.error(err);
      setErrorMsg("Произошла ошибка при анализе изображения. Пожалуйста, попробуйте еще раз.");
      setAppState(AppState.ERROR);
    }
  };

  const reset = () => {
    setAppState(AppState.IDLE);
    setMainImage(null);
    setFullDataUrl(null);
    setAccessories([]);
    setStyleDescription("");
    if (fileInputRef.current) {
        fileInputRef.current.value = "";
    }
  };

  const handleDownloadBoard = async () => {
    setIsDownloading(true);
    try {
        const width = 1080;
        const height = 1920; // 9:16 Aspect Ratio

        // Create a new container for the "Style Board" export
        const exportContainer = document.createElement('div');
        
        // Styles for the export container
        exportContainer.style.width = `${width}px`;
        exportContainer.style.height = `${height}px`;
        exportContainer.style.backgroundColor = '#faf9f6'; // Clean Alabaster White
        exportContainer.style.padding = '100px 60px'; // Generous padding
        exportContainer.style.boxSizing = 'border-box';
        exportContainer.style.position = 'relative';
        exportContainer.style.fontFamily = "'Inter', sans-serif";
        exportContainer.style.overflow = 'hidden';
        
        // Header Section - Minimal & Elegant
        const header = document.createElement('div');
        header.style.textAlign = 'center';
        header.style.marginBottom = '80px';
        header.style.position = 'relative';
        header.style.zIndex = '10';

        const subtitle = document.createElement('h2');
        subtitle.innerText = `EDITED BY GEMINI • ${new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }).toUpperCase()}`;
        subtitle.style.fontSize = '14px';
        subtitle.style.letterSpacing = '0.3em';
        subtitle.style.fontWeight = '500';
        subtitle.style.color = '#a0a0a0'; // Soft grey
        subtitle.style.marginBottom = '25px';
        
        const title = document.createElement('h1');
        title.innerText = styleDescription || "The Edit";
        title.style.fontSize = '82px';
        title.style.lineHeight = '0.9';
        title.style.fontWeight = '300';
        title.style.color = '#1a1a1a';
        title.style.fontFamily = "'Caveat', cursive"; // Organic handwriting feel
        title.style.maxWidth = '80%';
        title.style.margin = '0 auto';
        
        header.appendChild(subtitle);
        header.appendChild(title);
        exportContainer.appendChild(header);

        // Prepare items list including Main Image
        const itemsToRender = [];
        
        // Add main image first
        if (mainImage) {
            itemsToRender.push({
                type: 'main',
                image: mainImage,
                name: "inspiration",
                description: "The starting point"
            });
        }
        
        // Add accessories
        accessories.forEach(acc => {
            if (acc.generatedImage) {
                itemsToRender.push({
                    type: 'accessory',
                    image: acc.generatedImage,
                    name: acc.name,
                    description: acc.description
                });
            }
        });

        // Content Area - Organic Flow
        const totalItems = itemsToRender.length;
        const startY = 350; // Start below header
        const availableHeight = height - startY - 150; 
        const verticalStep = availableHeight / Math.max(totalItems, 1);

        itemsToRender.forEach((item, index) => {
            const itemContainer = document.createElement('div');
            itemContainer.style.position = 'absolute';
            itemContainer.style.display = 'flex';
            itemContainer.style.flexDirection = 'column';
            // Varied widths for natural look
            const randomWidth = Math.floor(Math.random() * (550 - 420 + 1) + 420);
            itemContainer.style.width = `${randomWidth}px`;
            
            // Positioning Logic - Organic Scatter
            const isLeft = index % 2 === 0;
            
            // Random Jitter for organic placement
            const jitterX = (Math.random() * 120) - 60; 
            const jitterY = (Math.random() * 100) - 50;
            
            // Base positions
            const topPos = startY + (index * verticalStep) + jitterY;
            
            // More extreme horizontal placement for tension/negative space
            const leftPos = (isLeft ? 80 : 1080 - randomWidth - 80) + jitterX;

            itemContainer.style.top = `${topPos}px`;
            itemContainer.style.left = `${leftPos}px`;
            
            // Slight Rotation (-6 to 6 deg)
            const rotation = (Math.random() * 12) - 6;
            itemContainer.style.transform = `rotate(${rotation}deg)`;
            itemContainer.style.zIndex = (index + 1).toString();

            // Image
            const img = document.createElement('img');
            img.src = `data:image/jpeg;base64,${item.image}`;
            img.style.width = '100%';
            img.style.height = 'auto';
            img.style.objectFit = 'contain';
            
            // Styling based on type
            if (item.type === 'main') {
                // Main image styling: No multiply, add photo border/shadow
                img.style.boxShadow = '0 20px 30px rgba(0,0,0,0.15)';
                img.style.backgroundColor = 'white'; // In case transparent
                img.style.padding = '12px'; // Photo border effect
                img.style.borderRadius = '2px';
            } else {
                // Accessory styling: Cutout effect
                // CRITICAL STYLE: Multiply blend mode makes the white background of the generated item
                // dissolve into the beige background of the board, creating a "cutout" look.
                img.style.mixBlendMode = 'multiply';
                // Very soft, diffuse shadow for "floating" feel (no hard edges)
                img.style.filter = 'drop-shadow(0 30px 50px rgba(0,0,0,0.12))';
            }

            img.style.marginBottom = '20px';
            
            // Text Note - Minimalist & Editorial
            const note = document.createElement('div');
            // NO BACKGROUND BOX - Text floats directly on canvas
            note.style.textAlign = isLeft ? 'left' : 'right'; // Align text towards the outside or naturally
            note.style.padding = '0 10px';
            note.style.opacity = '0.9';

            const nameEl = document.createElement('h3');
            nameEl.innerText = item.name.toLowerCase(); // Lowercase for chic minimalist vibe
            nameEl.style.fontSize = '38px';
            nameEl.style.fontFamily = "'Caveat', cursive";
            nameEl.style.color = '#2a2a2a';
            nameEl.style.margin = '0 0 8px 0';
            nameEl.style.lineHeight = '1';
            
            const descEl = document.createElement('p');
            descEl.innerText = item.description;
            descEl.style.fontSize = '16px';
            descEl.style.fontFamily = "'Inter', sans-serif";
            descEl.style.color = '#555'; // Softer grey
            descEl.style.lineHeight = '1.5';
            descEl.style.fontWeight = '400';
            descEl.style.letterSpacing = '0.02em';
            
            note.appendChild(nameEl);
            note.appendChild(descEl);
            
            // Arrange image and text based on alignment to vary the layout
            if (isLeft && index % 3 === 0) {
                 // Occasionally put text above for variety
                 itemContainer.appendChild(note);
                 itemContainer.appendChild(img);
            } else {
                 itemContainer.appendChild(img);
                 itemContainer.appendChild(note);
            }
            
            exportContainer.appendChild(itemContainer);
        });

        // Render off-screen
        const hiddenWrapper = document.createElement('div');
        hiddenWrapper.style.position = 'fixed';
        hiddenWrapper.style.top = '-10000px';
        hiddenWrapper.style.left = '-10000px';
        hiddenWrapper.style.zIndex = '-1000';
        hiddenWrapper.appendChild(exportContainer);
        document.body.appendChild(hiddenWrapper);

        const canvas = await html2canvas(exportContainer, {
            scale: 1, 
            backgroundColor: '#faf9f6',
            logging: false,
            useCORS: true,
            width: width,
            height: height
        });
        
        // Clean up
        document.body.removeChild(hiddenWrapper);
        
        const link = document.createElement('a');
        link.download = `style-edit-${Date.now()}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    } catch (err) {
        console.error("Failed to download board:", err);
        alert("Не удалось сохранить коллаж.");
    } finally {
        setIsDownloading(false);
    }
  };

  // Drag and Drop Handlers
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, position: number) => {
    dragItem.current = position;
    setDraggingIndex(position);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>, position: number) => {
    e.preventDefault();
    if (dragItem.current === null || dragItem.current === position) return;

    const newItems = [...accessories];
    const draggedItemContent = newItems[dragItem.current];
    newItems.splice(dragItem.current, 1);
    newItems.splice(position, 0, draggedItemContent);

    dragItem.current = position;
    setDraggingIndex(position);
    setAccessories(newItems);
  };

  const handleDragEnd = (e: React.DragEvent<HTMLDivElement>) => {
    dragItem.current = null;
    setDraggingIndex(null);
  };

  // Predefined rotations for a natural look on the corkboard view
  const rotations = [-2, 1, -1, 2, -1, 1];

  // Placeholder cards for the analyzing state
  const loadingPlaceholders = [1, 2, 3];

  return (
    <div className="min-h-screen corkboard-pattern flex flex-col items-center p-4 md:p-8 overflow-x-hidden">
      
      {/* Audio Element */}
      <audio 
        ref={audioRef} 
        loop 
        src="https://assets.mixkit.co/music/preview/mixkit-piano-reflections-22.mp3" 
      />

      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm p-4 rounded-lg shadow-md mb-8 max-w-2xl w-full text-center border-2 border-amber-900/10 z-50 relative">
        <h1 className="text-4xl font-handwritten text-amber-900 mb-2">Мой Стильный Коллаж</h1>
        <p className="text-amber-800/80">
            {appState === AppState.IDLE && "Загрузите фото вашего наряда, и мы разберем его на детали."}
            {appState === AppState.ANALYZING && "Анализируем образ..."}
            {appState === AppState.GENERATING_ITEMS && "Создаем стильную подборку..."}
            {appState === AppState.COMPLETE && styleDescription}
            {appState === AppState.ERROR && "Упс, что-то пошло не так."}
        </p>
        
        {/* Audio Toggle Button */}
        <button 
            onClick={toggleMute}
            className="absolute top-4 right-4 p-2 text-amber-900/60 hover:text-amber-900 transition-colors"
            title={isMuted ? "Включить звук" : "Выключить звук"}
        >
            {isMuted ? (
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
                </svg>
            ) : (
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
                </svg>
            )}
        </button>
      </header>

      {/* Main Content Area */}
      <main className="w-full max-w-6xl flex flex-col items-center gap-8 relative">
        
        {/* Upload State */}
        {appState === AppState.IDLE && (
           <div className="w-full max-w-md">
            <label 
              htmlFor="file-upload" 
              className="flex flex-col items-center justify-center w-full h-64 border-4 border-dashed border-amber-900/30 rounded-lg cursor-pointer bg-white/40 hover:bg-white/60 transition-colors"
            >
              <div className="flex flex-col items-center justify-center pt-5 pb-6">
                <svg className="w-12 h-12 mb-4 text-amber-900/60" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 20 16">
                    <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 13h3a3 3 0 0 0 0-6h-.025A5.56 5.56 0 0 0 16 6.5 5.5 0 0 0 5.207 5.021C5.137 5.017 5.071 5 5 5a4 4 0 0 0 0 8h2.167M10 15V6m0 0L8 8m2-2 2 2"/>
                </svg>
                <p className="mb-2 text-sm text-amber-900 font-semibold">Нажмите для загрузки</p>
                <p className="text-xs text-amber-900/70">PNG, JPG (MAX. 5MB)</p>
              </div>
              <input 
                id="file-upload" 
                ref={fileInputRef}
                type="file" 
                className="hidden" 
                accept="image/*"
                onChange={handleFileUpload} 
              />
            </label>
           </div>
        )}

        {/* Customization Controls */}
        {(appState !== AppState.IDLE && fullDataUrl) && (
            <div className="bg-white/90 backdrop-blur-sm p-4 rounded-lg shadow-sm w-full max-w-2xl flex flex-wrap gap-6 items-center border border-amber-900/10 z-40 justify-center">
                <div className="flex items-center gap-2">
                    <label className="text-sm font-medium text-amber-900">Рамка:</label>
                    <select 
                        value={borderConfig.style}
                        onChange={(e) => setBorderConfig({...borderConfig, style: e.target.value})}
                        className="bg-white border border-amber-900/20 rounded px-2 py-1 text-sm text-amber-900 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    >
                        <option value="none">Нет</option>
                        <option value="solid">Сплошная</option>
                        <option value="dashed">Пунктир</option>
                        <option value="dotted">Точки</option>
                        <option value="double">Двойная</option>
                    </select>
                </div>
                
                {borderConfig.style !== 'none' && (
                    <>
                        <div className="flex items-center gap-2">
                            <label className="text-sm font-medium text-amber-900">Цвет:</label>
                            <input 
                                type="color" 
                                value={borderConfig.color}
                                onChange={(e) => setBorderConfig({...borderConfig, color: e.target.value})}
                                className="w-8 h-8 rounded cursor-pointer border-0 p-0"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <label className="text-sm font-medium text-amber-900">Толщина:</label>
                            <input 
                                type="range" 
                                min="1" 
                                max="10" 
                                value={borderConfig.width}
                                onChange={(e) => setBorderConfig({...borderConfig, width: parseInt(e.target.value)})}
                                className="w-24 accent-amber-600 cursor-pointer"
                            />
                        </div>
                    </>
                )}
            </div>
        )}

        {/* Collage Display - Masonry Layout */}
        {(appState !== AppState.IDLE && fullDataUrl) && (
          <div 
            ref={boardRef}
            className="w-full columns-1 sm:columns-2 lg:columns-3 gap-6 space-y-6 pb-20 p-8 rounded-xl"
          >
            
            {/* Main Outfit (Shown on screen, but excluded from export) */}
            <div className="break-inside-avoid mb-6">
               <PhotoCard 
                 imageSrc={fullDataUrl} 
                 caption="Ваш образ"
                 rotation={-2}
                 className="w-full shadow-lg"
                 borderColor={borderConfig.color}
                 borderStyle={borderConfig.style}
                 borderWidth={borderConfig.width}
               />
            </div>

            {/* Loading Placeholders (During Analysis) */}
            {appState === AppState.ANALYZING && loadingPlaceholders.map((_, index) => (
               <div key={`loading-${index}`} className="break-inside-avoid mb-6">
                  <PhotoCard 
                    imageSrc=""
                    loading={true}
                    caption="Подбираем..."
                    rotation={rotations[index % rotations.length]}
                    className="w-full opacity-90"
                    borderColor={borderConfig.color}
                    borderStyle={borderConfig.style}
                    borderWidth={borderConfig.width}
                  />
               </div>
            ))}

            {/* Generated Items - Draggable */}
            {accessories.map((item, index) => (
               <div 
                 key={item.id} 
                 className={`break-inside-avoid mb-6 cursor-move transition-opacity duration-200 ${draggingIndex === index ? 'opacity-40' : 'opacity-100'}`}
                 draggable
                 onDragStart={(e) => handleDragStart(e, index)}
                 onDragEnter={(e) => handleDragEnter(e, index)}
                 onDragEnd={handleDragEnd}
                 onDragOver={(e) => e.preventDefault()} // Allow drop
               >
                  <PhotoCard 
                    imageSrc={item.generatedImage || ""} 
                    loading={item.isLoading}
                    caption={item.name}
                    description={item.description}
                    rotation={rotations[(index + 1) % rotations.length]}
                    className="w-full pointer-events-none" // Disable pointer events on children to prevent drag issues with image
                    borderColor={borderConfig.color}
                    borderStyle={borderConfig.style}
                    borderWidth={borderConfig.width}
                  />
               </div>
            ))}

          </div>
        )}

        {/* Error Message */}
        {errorMsg && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative" role="alert">
                <strong className="font-bold">Ошибка! </strong>
                <span className="block sm:inline">{errorMsg}</span>
                <button onClick={reset} className="mt-2 underline font-bold">Попробовать снова</button>
            </div>
        )}

        {/* Floating Action Buttons */}
        {appState !== AppState.IDLE && (
            <div className="fixed bottom-8 right-8 flex flex-col gap-4 z-50">
                {/* Save Board Button */}
                {appState === AppState.COMPLETE && (
                    <button 
                        onClick={handleDownloadBoard}
                        disabled={isDownloading}
                        className="bg-emerald-700 text-white p-4 rounded-full shadow-lg hover:bg-emerald-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                        title="Сохранить Style Board"
                    >
                         {isDownloading ? (
                            <svg className="animate-spin h-6 w-6" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                         ) : (
                            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M12 12.75l-3-3m3 3 3-3m-3 3V3" />
                            </svg>
                         )}
                         <span className="font-medium hidden md:inline">Сохранить Капсулу</span>
                    </button>
                )}

                {/* Reset Button */}
                <button 
                    onClick={reset}
                    className="bg-amber-900 text-white p-4 rounded-full shadow-lg hover:bg-amber-800 transition-colors flex items-center justify-center gap-2"
                    title="Новый образ"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    <span className="font-medium hidden md:inline">Новый образ</span>
                </button>
            </div>
        )}
      </main>
    </div>
  );
};

export default App;
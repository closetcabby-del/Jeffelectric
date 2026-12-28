/* Re-encode optional photos before upload, stripping embedded EXIF/location data and original filenames. */
(() => {
  'use strict';
  function load(file) {
    return new Promise((resolve,reject)=>{
      const image=new Image(), url=URL.createObjectURL(file);
      image.onload=()=>{URL.revokeObjectURL(url);resolve(image);};
      image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Invalid image'));};
      image.src=url;
    });
  }
  async function sanitize(file,budget,index) {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) &&
        !(file.type==='' && /\.(jpe?g|png|webp)$/i.test(file.name))) throw new Error('Unsupported image');
    const image=await load(file), canvas=document.createElement('canvas');
    try {
      const context=canvas.getContext('2d');if(!context || !image.naturalWidth || !image.naturalHeight)throw new Error('Invalid image');
      let maxSide=3840, quality=.93;
      for(let attempt=0;attempt<14;attempt++) {
        const scale=Math.min(1,maxSide/Math.max(image.naturalWidth,image.naturalHeight));
        canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
        context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
        context.drawImage(image,0,0,canvas.width,canvas.height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
        if(blob && blob.type==='image/jpeg' && blob.size>0 && blob.size<=budget)
          return new File([blob],'project-photo-'+String(index+1).padStart(2,'0')+'.jpg',{type:'image/jpeg'});
        if(quality>.66)quality-=.09;else{maxSide=Math.round(maxSide*.78);quality=.88;}
      }
      throw new Error('Image exceeds the upload size limit');
    } finally {canvas.width=canvas.height=0;}
  }
  window.jePreparePrivatePhotos = async (files, maxBytes, onProgress=()=>{}) => {
    let remaining=maxBytes;const result=[];
    for(let i=0;i<files.length;i++) {
      onProgress(i+1,files.length);
      const budget=Math.floor(remaining/(files.length-i));
      const photo=await sanitize(files[i],budget,i);
      result.push(photo);remaining-=photo.size;
    }
    return result;
  };
})();

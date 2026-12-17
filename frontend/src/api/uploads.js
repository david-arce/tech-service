import { api } from './client';
import { USE_MOCKS, mockDelay } from './mockClient';

export const uploadsApi = {
  // Requerimiento 7: adjuntar fotografías al registrar una cámara.
  // Recibe un array de File (input type="file" multiple) y devuelve las URLs.
  uploadCameraPhotos: (files) => {
    if (USE_MOCKS) {
      // En modo mock no hay backend real que reciba el archivo; generamos
      // URLs de objeto locales (blob:) solo para poder previsualizarlas
      // durante la sesión de pruebas. No persisten al recargar la página.
      const urls = Array.from(files).map((file) => URL.createObjectURL(file));
      return mockDelay({ urls }, 500);
    }

    const formData = new FormData();
    Array.from(files).forEach((file) => formData.append('files', file));

    return api
      .post('/uploads/camera-photos', formData, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data);
  },
};

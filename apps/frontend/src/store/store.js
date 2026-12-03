import { configureStore } from '@reduxjs/toolkit'
import { monitorApi } from './monitorApi'

export const store = configureStore({
  reducer: {
    [monitorApi.reducerPath]: monitorApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(monitorApi.middleware),
})
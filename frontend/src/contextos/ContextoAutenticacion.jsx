import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../api/supabase'

// Creamos el contexto
const ContextoAutenticacion = createContext()

// Proveedor que envuelve toda la app
export function ProveedorAutenticacion({ children }) {
  const [usuario, setUsuario] = useState(null)
  const [cargando, setCargando] = useState(true)

  useEffect(() => {
    // Obtener sesión actual al cargar
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUsuario(session?.user ?? null)
      setCargando(false)
    })

    // Escuchar cambios en autenticación (login, logout, registro)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUsuario(session?.user ?? null)
      setCargando(false)
    })

    // Limpiar suscripción cuando el componente se desmonte
    return () => subscription.unsubscribe()
  }, [])

  // Función para iniciar sesión
  const iniciarSesion = async (correo, contrasena) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: correo,
      password: contrasena
    })
    return { data, error }
  }

  // Función para registrar usuario
  const registrar = async (correo, contrasena, nombreUsuario, nombreCompleto) => {
    const { data, error } = await supabase.auth.signUp({
      email: correo,
      password: contrasena,
      options: {
        data: {
          nombre_usuario: nombreUsuario,
          nombre_completo: nombreCompleto
        }
      }
    })
    return { data, error }
  }

  // Función para cerrar sesión
  const cerrarSesion = async () => {
    const { error } = await supabase.auth.signOut()
    return { error }
  }

  // Valores que estarán disponibles para toda la app
  const valor = {
    usuario,        // Datos del usuario logueado
    cargando,       // Estado de carga
    iniciarSesion,  // Función para login
    registrar,      // Función para registro
    cerrarSesion    // Función para logout
  }

  return (
    <ContextoAutenticacion.Provider value={valor}>
      {children}
    </ContextoAutenticacion.Provider>
  )
}

// Hook personalizado para usar el contexto en cualquier componente
export function useAutenticacion() {
  const contexto = useContext(ContextoAutenticacion)
  
  // Si se usa fuera del Proveedor, lanzar error
  if (!contexto) {
    throw new Error('useAutenticacion debe usarse dentro de ProveedorAutenticacion')
  }
  
  return contexto
}
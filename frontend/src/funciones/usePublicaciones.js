import { useState, useEffect } from 'react'
import { supabase } from '../api/supabase'

export function usePublicaciones(usuarioId = null) {
  const [publicaciones, setPublicaciones] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState(null)

  // Función para obtener publicaciones
  const obtenerPublicaciones = async () => {
    try {
      setCargando(true)
      
      // Construir consulta a Supabase
      let consulta = supabase
        .from('publicaciones')
        .select(`
          *,
          usuarios:usuario_id (
            nombre_usuario,
            nombre_completo,
            foto_perfil
          ),
          me_gusta (count),
          comentarios (count)
        `)
        .eq('eliminada', false)  // Solo no eliminadas
        .order('fecha_creacion', { ascending: false }) // Más recientes primero

      // Si se pasa un usuarioId, filtrar por ese usuario
      if (usuarioId) {
        consulta = consulta.eq('usuario_id', usuarioId)
      }

      const { data, error } = await consulta
      
      if (error) throw error
      setPublicaciones(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setCargando(false)
    }
  }

  // Cargar publicaciones al montar el componente o cuando cambie usuarioId
  useEffect(() => {
    obtenerPublicaciones()
  }, [usuarioId])

  // Función para crear publicación
  const crearPublicacion = async (publicacion) => {
    try {
      const { data, error } = await supabase
        .from('publicaciones')
        .insert(publicacion)
        .select()
      
      if (error) throw error
      
      // Recargar publicaciones
      await obtenerPublicaciones()
      return { data, error: null }
    } catch (err) {
      return { data: null, error: err.message }
    }
  }

  // Función para dar Me Gusta
  const darMeGusta = async (publicacionId, usuarioId) => {
    try {
      const { error } = await supabase
        .from('me_gusta')
        .insert({ 
          publicacion_id: publicacionId, 
          usuario_id: usuarioId 
        })
      
      if (error) throw error
      
      // Recargar para actualizar contador
      await obtenerPublicaciones()
      return { error: null }
    } catch (err) {
      return { error: err.message }
    }
  }

  // Función para quitar Me Gusta
  const quitarMeGusta = async (publicacionId, usuarioId) => {
    try {
      const { error } = await supabase
        .from('me_gusta')
        .delete()
        .eq('publicacion_id', publicacionId)
        .eq('usuario_id', usuarioId)
      
      if (error) throw error
      
      // Recargar para actualizar contador
      await obtenerPublicaciones()
      return { error: null }
    } catch (err) {
      return { error: err.message }
    }
  }

  // Función para eliminar publicación (marcar como eliminada)
  const eliminarPublicacion = async (publicacionId) => {
    try {
      const { error } = await supabase
        .from('publicaciones')
        .update({ eliminada: true })
        .eq('id_publicacion', publicacionId)
      
      if (error) throw error
      
      // Recargar publicaciones
      await obtenerPublicaciones()
      return { error: null }
    } catch (err) {
      return { error: err.message }
    }
  }

  // Retornar todo para usar en los componentes
  return {
    publicaciones,      // Lista de publicaciones
    cargando,          // Estado de carga
    error,             // Mensaje de error si hay
    crearPublicacion,  // Función para crear
    darMeGusta,        // Función para dar like
    quitarMeGusta,     // Función para quitar like
    eliminarPublicacion, // Función para eliminar
    recargar: obtenerPublicaciones // Función para recargar manual
  }
}
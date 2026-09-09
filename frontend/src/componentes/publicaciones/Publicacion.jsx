import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAutenticacion } from '../../contextos/ContextoAutenticacion'
import { usePublicaciones } from '../../funciones/usePublicaciones'
import './EstilosPublicacion.css'

export function Publicacion({ publicacion }) {
  const { usuario } = useAutenticacion()
  const { darMeGusta, quitarMeGusta } = usePublicaciones()
  const [likeCargando, setLikeCargando] = useState(false)

  const tieneLike = publicacion.me_gusta?.some(
    like => like.usuario_id === usuario?.id
  )

  const cantidadLikes = publicacion.me_gusta?.length || 0
  const cantidadComentarios = publicacion.comentarios?.length || 0

  const manejarLike = async () => {
    if (likeCargando || !usuario) return
    setLikeCargando(true)
    
    if (tieneLike) {
      await quitarMeGusta(publicacion.id_publicacion, usuario.id)
    } else {
      await darMeGusta(publicacion.id_publicacion, usuario.id)
    }
    
    setLikeCargando(false)
  }

  const formatearFecha = (fecha) => {
    const ahora = new Date()
    const fechaPub = new Date(fecha)
    const diff = Math.floor((ahora - fechaPub) / 1000 / 60)
    
    if (diff < 1) return 'Ahora mismo'
    if (diff < 60) return `${diff}m`
    if (diff < 1440) return `${Math.floor(diff / 60)}h`
    if (diff < 43200) return `${Math.floor(diff / 1440)}d`
    return fechaPub.toLocaleDateString('es-ES')
  }

  return (
    <div className="publicacion">
      {/* Cabecera con info del usuario */}
      <div className="publicacion-cabecera">
        <Link to={`/perfil/${publicacion.usuarios?.nombre_usuario}`}>
          <img 
            src={publicacion.usuarios?.foto_perfil || '/default-avatar.png'} 
            alt="Avatar"
            className="avatar-publicacion"
          />
        </Link>
        <Link to={`/perfil/${publicacion.usuarios?.nombre_usuario}`} className="nombre-usuario">
          {publicacion.usuarios?.nombre_usuario}
        </Link>
        <span className="fecha-publicacion">{formatearFecha(publicacion.fecha_creacion)}</span>
      </div>

      {/* Contenido de la publicación */}
      <div className="publicacion-contenido">
        {publicacion.tipo === 'IMAGEN' && (
          <img src={publicacion.media_url} alt="Publicación" className="imagen-publicacion" />
        )}
        {publicacion.tipo === 'VIDEO' && (
          <video src={publicacion.media_url} controls className="video-publicacion" />
        )}
        {publicacion.descripcion && (
          <p className="descripcion-publicacion">{publicacion.descripcion}</p>
        )}
        {publicacion.ubicacion && (
          <p className="ubicacion-publicacion">📍 {publicacion.ubicacion}</p>
        )}
      </div>

      {/* Acciones */}
      <div className="publicacion-acciones">
        <button onClick={manejarLike} className="boton-like" disabled={likeCargando}>
          {tieneLike ? '❤️' : '🤍'}
          <span className="contador">{cantidadLikes}</span>
        </button>
        <button className="boton-comentar">
          💬 <span className="contador">{cantidadComentarios}</span>
        </button>
        <button className="boton-compartir">↗️</button>
        <button className="boton-guardar">🔖</button>
      </div>
    </div>
  )
}
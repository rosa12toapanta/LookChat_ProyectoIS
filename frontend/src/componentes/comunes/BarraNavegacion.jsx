import { Link, useNavigate } from 'react-router-dom'
import { useAutenticacion } from '../../contextos/ContextoAutenticacion'
import './EstilosBarraNavegacion.css'

export function BarraNavegacion() {
  const { usuario, cerrarSesion } = useAutenticacion()
  const navegar = useNavigate()

  const manejarCerrarSesion = async () => {
    await cerrarSesion()
    navegar('/iniciar-sesion')
  }

  return (
    <nav className="barra-navegacion">
      <div className="contenedor-barra">
        <Link to="/" className="logo-barra">
          📸 LookChat
        </Link>

        <div className="enlaces-barra">
          <Link to="/" className="enlace-barra" title="Inicio">
            🏠
          </Link>
          <Link to="/explorar" className="enlace-barra" title="Explorar">
            🔍
          </Link>
          <Link to="/crear" className="enlace-barra" title="Crear publicación">
            ➕
          </Link>
          <Link to="/notificaciones" className="enlace-barra" title="Notificaciones">
            🔔
          </Link>
          <Link to={`/perfil/${usuario?.user_metadata?.nombre_usuario || 'perfil'}`} className="enlace-barra">
            👤
          </Link>
          <button onClick={manejarCerrarSesion} className="enlace-barra boton-cerrar-sesion" title="Cerrar sesión">
            🚪
          </button>
        </div>
      </div>
    </nav>
  )
}
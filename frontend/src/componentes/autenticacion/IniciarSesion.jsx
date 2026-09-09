import { useState, useEffect } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import { useAutenticacion } from '../../contextos/ContextoAutenticacion'
import { supabase } from '../../api/supabase'
import './EstilosAutenticacion.css'

export function IniciarSesion() {
  const [correo, setCorreo] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState('')
  const [mensajeExito, setMensajeExito] = useState('')
  const [cargando, setCargando] = useState(false)
  const [verContrasena, setVerContrasena] = useState(false)
  
  const { iniciarSesion } = useAutenticacion()
  const navegar = useNavigate()
  const ubicacion = useLocation()

  // DETECTAR CONFIRMACIÓN DE CORREO DESDE LA URL
  useEffect(() => {
    const params = new URLSearchParams(ubicacion.search)
    const confirmado = params.get('confirmed')
    
    if (confirmado === 'true') {
      setMensajeExito('✅ ¡Correo confirmado exitosamente! Ahora puedes iniciar sesión.')
      
      // Limpiar la URL después de 5 segundos
      setTimeout(() => {
        navegar('/iniciar-sesion', { replace: true })
      }, 5000)
    }

    // Mensaje desde el registro
    if (ubicacion.state?.mensaje) {
      setMensajeExito(ubicacion.state.mensaje)
      window.history.replaceState({}, document.title)
    }
  }, [ubicacion, navegar])

  const manejarEnvio = async (e) => {
    e.preventDefault()
    setError('')
    setMensajeExito('')
    setCargando(true)

    try {
      const { data, error } = await iniciarSesion(correo, contrasena)
      
      if (error) {
        if (error.message.includes('Invalid login credentials')) {
          throw new Error('Correo o contraseña incorrectos')
        }
        if (error.message.includes('Email not confirmed')) {
          throw new Error('📧 Por favor confirma tu correo electrónico. Revisa tu bandeja de entrada o spam.')
        }
        throw error
      }
      
      navegar('/')
    } catch (error) {
      setError(error.message)
    } finally {
      setCargando(false)
    }
  }

  const reenviarConfirmacion = async () => {
    if (!correo) {
      setError('📧 Ingresa tu correo para reenviar la confirmación')
      return
    }

    setCargando(true)
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: correo,
        options: {
          emailRedirectTo: `${window.location.origin}/iniciar-sesion?confirmed=true`
        }
      })

      if (error) throw error
      
      setMensajeExito('📧 ¡Correo de confirmación reenviado! Revisa tu bandeja de entrada o spam.')
      setError('')
    } catch (error) {
      setError('❌ Error al reenviar: ' + error.message)
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="contenedor-autenticacion">
      <div className="tarjeta-autenticacion">
        <div className="cabecera-autenticacion">
          <h1>📸 LookChat</h1>
          <p>Inicia sesión para continuar</p>
        </div>

        <form onSubmit={manejarEnvio} className="formulario-autenticacion">
          {error && <div className="error-autenticacion">{error}</div>}
          {mensajeExito && <div className="mensaje-exito">{mensajeExito}</div>}

          <div className="grupo-formulario">
            <input
              type="email"
              placeholder="Correo electrónico"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              required
              disabled={cargando}
            />
          </div>

          <div className="grupo-formulario grupo-formulario-contrasena">
            <input
              type={verContrasena ? 'text' : 'password'}
              placeholder="Contraseña"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              required
              disabled={cargando}
            />
            <button
              type="button"
              className="boton-ver-contrasena"
              onClick={() => setVerContrasena(!verContrasena)}
              tabIndex="-1"
              aria-label={verContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            >
              {verContrasena ? '🙈' : '👁️'}
            </button>
          </div>

          <button 
            type="submit" 
            className="boton-autenticacion" 
            disabled={cargando}
          >
            {cargando ? 'Iniciando sesión...' : 'Iniciar sesión'}
          </button>

          <div className="divisor-autenticacion">
            <span>o</span>
          </div>
        </form>

        <div className="pie-autenticacion">
          <p>
            ¿No tienes cuenta? <Link to="/registrarse" className="enlace-autenticacion">Regístrate</Link>
          </p>
          {error && error.includes('confirma tu correo') && (
            <p style={{ marginTop: '10px', fontSize: '13px' }}>
              <button 
                onClick={reenviarConfirmacion}
                className="boton-reenviar"
                disabled={cargando}
              >
                📧 Reenviar correo de confirmación
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
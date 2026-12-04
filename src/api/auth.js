import axios from 'axios'
import settings from '../settings'

export const loginApi = async ({id, password}) => {
    const res = await axios({
        method: 'post',
        validateStatus: status => status < 500,
        url: `${settings.api_prefix}/token/`,
        data: {
            username:id,
            password: password
        }
    })
    return res
}


export const isLoginedApi = async ({access}) => {
    const res = await axios({
        method: 'post',
        validateStatus: status => status < 500,
        url: `${settings.api_prefix}/token/verify/`,
        data: {
            'token': access
        }
    })

    return res
}

export const refreshTokenApi = async ({refresh}) => {
    const res = await axios({
        method: 'post',
        validateStatus: status => status < 500,
        url: `${settings.api_prefix}/token/refresh/`,
        data: {
            refresh: refresh
        }
    })

    return res
}
export function tokenStorage() {
    return sessionStorage.getItem('access') || sessionStorage.getItem('refresh') ? sessionStorage : localStorage;
}

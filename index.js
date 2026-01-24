const aedes = require('aedes')()
const mqtt = require('net').createServer(aedes.handle)
const http = require('express')()
const bodyParser = require('body-parser')
const { randomInt } = require('crypto')
const { Liquid } = require('liquidjs')
const template = new Liquid({
  root: __dirname, // for layouts and partials
  extname: '.liquid'
})

const ports = {
  mqtt: 9000,
  http: 8080,
}

const cmd_line_args = process.argv.slice(2)

const TABLE_NUMBER = "100"


var _config = {"ts":1733336451667,"roulette_type":0,"strType":"FR37","skin":0,"tableNumber":TABLE_NUMBER,"strSkin":"BALL","noSmoking":true,"signBoardLang":["es","es","OFF"],"croupierLang":["es","OFF","OFF"],"openTime":{"ts":1733336451667,"left":0,"limit":0}}
var _status = {"table_state":0,"last_numbers":[17,27,33,0,18,20,7,29,18,18,19,30,15,15,36,4,17,31,17,14,14,1,21,5,20,32,35,35,25,4],"statistics":[7,8,5,4,6,8,13,5,4,5,3,1,5,6,8,6,4,4,11,5,6,3,0,5,8,3,5,2,5,7,6,3,3,6,5,9,6],"ts":1733331989296,"betConfig":{"max":10000,"min":10,"chip":10,"b36":10,"b18":20,"b12":30,"b9":40,"b6":60,"b7":50,"bCha1":300,"bCha2":200},"historicalStatistics":{"green":4,"_1_18":53,"_19_36":44,"red":48,"black":49,"even":52,"odd":45,"d1":27,"d2":33,"d3":38,"c1":34,"c2":33,"c3":30,"hot":[6,18,35,24,14,5,1,29,0,36,33,30,20,15,13,4,34,28,26],"cold":[22,11,27,10,21,25,31,32,3,8,16,17,2,7,9,12,19,23]},"services":"HWA"}
var clients = {}
var server_id = ''
var client_id = ''


// Helper Functions
function get_client(device_id) {
  return Object.keys(clients).find(key => clients[key] === device_id)
}

function mqtt_publish(topic, payload) {
  var t = Date.now()
  payload.ts = t
  aedes.publish({topic: topic, payload: JSON.stringify(payload), retain: true })
}

function get_command_line(param) {
  const index = cmd_line_args.indexOf(param)
  if (index !== -1) {
    return index + 1 < cmd_line_args.length && !cmd_line_args[index + 1].startsWith('-') ? cmd_line_args[index + 1] : true
  }
  return null
}


// HTTP initialization
http.engine('liquid', template.express())
http.set('view engine', 'liquid')
http.set('views', ['./'])
http.use(bodyParser.urlencoded({ extended: true }))
http.use(bodyParser.json())


// Start servers
http.listen(ports.http, () => {
  console.log('HTTP server running on URL: http://localhost:' + ports.http)
})
mqtt.listen(ports.mqtt, () => {
  console.log('MQTT broker running on port:', ports.mqtt)

  // Add some random data
//  _status.statistics = Array(38).fill(0)
//  for (let i = 0; i < 300; i++) {
//    const winner = Math.floor(Math.random() * 38)
//    _status.last_numbers = [].concat(winner, _status.last_numbers).slice(0, 30)
//    _status.statistics[winner] += 1
//  }

  mqtt_publish('sts/' + server_id + '/s/' + client_id + '/config', _config)
  mqtt_publish('sts/' + server_id + '/s/' + client_id + '/status', _status)

  if (get_command_line('--demo_mode') !== null) {
    console.log("Starting Demo Mode")

    raffle_worker()
    skin_worker()
  }

  status_worker()
})


// Endpoints
http.get('/', (req, res) => {
  res.append('Refresh', 5)
  res.render('index', {
    title: "Simulador de ruleta MQTT",
    clients: clients,
    skin: _config.skin,
    winner: _status.last_numbers[0],
    table_number: TABLE_NUMBER,
    is_open: _status.table_state != 3,
  })
})


http.get('/raffle', (req, res) => {
  raffle()
  res.redirect('/')
})
function raffle() {
//  _status.table_state = 1
//  _status.ts = Date.now()
//  mqtt_publish('sts/' + server_id + '/s/' + client_id + '/status', _status)

//  // stress test
//  for (let i = 0; i < 6; i++) {
//    setTimeout(() => {
//      _status.ts = Date.now()
//      _status.table_state = i % 2

//      mqtt_publish('sts/' + server_id + '/s/' + client_id + '/status', _status)
//    }, 500 + (i * 500))
//  }

//  setTimeout(() => {
    _status.table_state = 2
    _status.ts = Date.now()
    mqtt_publish('sts/' + server_id + '/s/' + client_id + '/status', _status)

    setTimeout(() => {
      _status.ts = Date.now()
      _status.table_state = 0

      mqtt_publish('sts/' + server_id + '/s/' + client_id + '/status', _status)
    }, 3000)
//  }, 3500)
}
function raffle_worker() {
  // Raffle timeout
  setTimeout(() => {
    _status.last_numbers.unshift(String(randomInt(37)))
    _status.last_numbers.pop()
    raffle()
    raffle_worker()
//  }, 150000) // 2.5 minutes
  }, 55000) // 2.5 minutes
}


http.get('/skin', (req, res) => {
  skin(parseInt(req.query.s))
  res.redirect('/')
})
function skin(s) {
  _config.skin = s
  _config.ts = Date.now()
  mqtt_publish('sts/' + server_id + '/s/' + client_id + '/config', _config)
}
function skin_worker() {
  // Change skin timeout
  setTimeout(() => {
    skin((_config.skin + 1) % 5)
    skin_worker()
  }, 75000) // 55 secs
//  }, 300000) // 5 minutes
}
function status_worker() {
  setTimeout(() => {
    mqtt_publish('sts/' + server_id + '/s/' + client_id + '/status', _status)
    status_worker()
  }, 500) // per second
}


http.get('/winner', (req, res) => {
  _status.last_numbers[0] = (req.query.w == "00") ? 37 : parseInt(req.query.w)
  _status.ts = Date.now()
  mqtt_publish('sts/' + server_id + '/s/' + client_id + '/status', _status)

  res.redirect('/')
})


http.get('/change-status', (req, res) => {
  _status.table_state = _status.table_state == 3 ? 0 : 3
  _status.ts = Date.now()
  mqtt_publish('sts/' + server_id + '/s/' + client_id + '/status', _status)
  res.redirect('/')
})


// MQTT events
aedes.on('publish', function (packet, client) {
  if (client) {
    var data = JSON.parse(packet.payload.toString())
    if (data.status == "OK") {
      var regex = /\/([^\/]+)\/alive$/
      if (regex.test(packet.topic)) {
        var device_id = packet.topic.match(/\/([^\/]+)\/alive$/)[1]
        clients[device_id] = client
      }
    }
  }
})


aedes.on('clientDisconnect', function (device_id) {
  if (device_id) {
    delete clients[get_client(device_id)]
  }
})

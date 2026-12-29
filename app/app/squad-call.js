import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Text, View } from 'react-native';

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

function CallUnavailable() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Text style={{ color: '#C9CED4', textAlign: 'center' }}>Audio calls are not available in Expo Go.</Text>
    </View>
  );
}

// Stream needs native code, so load it only outside Expo Go.
export default isExpoGo ? CallUnavailable : require('../src/screens/SquadCallScreen').default;

import { StyleSheet, Text, View } from 'react-native';

export default function QuizSetupRoute() {
  return (
    <View style={styles.container}>
      <Text>Quiz</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
